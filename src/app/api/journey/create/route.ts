// POST /api/journey/create — creates a journey + Razorpay order for single upfront payment
// Supports international currencies via the `currency` field (defaults to INR)
import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '../../auth/[...nextauth]/route';
import dbConnect from '../../../../lib/mongodb';
import ActiveJourney from '../../../../models/ActiveJourney';
import Razorpay from 'razorpay';
import crypto from 'crypto';

const razorpay = new Razorpay({
    key_id: process.env.RAZORPAY_KEY_ID!,
    key_secret: process.env.RAZORPAY_KEY_SECRET!,
});

function generateOTP(): string {
    return Math.floor(1000 + Math.random() * 9000).toString();
}

// Razorpay-supported currencies (subset — common international ones)
// Razorpay's "international" flag must be enabled on the dashboard for non-INR currencies.
const SUPPORTED_CURRENCIES = [
    'INR', 'USD', 'EUR', 'GBP', 'AED', 'SGD', 'AUD', 'CAD', 'JPY', 'THB', 'MYR',
];

// Zero-decimal currencies (amount is in whole units, not sub-units)
const ZERO_DECIMAL_CURRENCIES = ['JPY'];

export async function POST(req: NextRequest) {
    try {
        const session = await getServerSession(authOptions);
        if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

        await dbConnect();

        const body = await req.json();
        const { source, destination, legs, totalCost, currency = 'INR', exchangeRate = 1 } = body;

        if (!source || !destination || !legs || !totalCost) {
            return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
        }

        // Validate currency
        const cur = currency.toUpperCase();
        if (!SUPPORTED_CURRENCIES.includes(cur)) {
            return NextResponse.json({ error: `Unsupported currency: ${currency}. Supported: ${SUPPORTED_CURRENCIES.join(', ')}` }, { status: 400 });
        }

        // Generate OTPs for driver legs (auto/taxi/cab)
        const processedLegs = legs.map((leg: any) => {
            if (['auto', 'taxi', 'cab'].includes(leg.type)) {
                return { ...leg, otp: generateOTP(), otpVerified: false, paymentDeducted: false };
            }
            return { ...leg, otpVerified: false, paymentDeducted: false };
        });

        // Convert the total cost for display purposes
        const convertedAmount = cur === 'INR' ? totalCost : +(totalCost * exchangeRate).toFixed(2);

        // ── ALWAYS charge in INR on Razorpay ──
        // International currency conversion is display-only on the frontend.
        // This avoids needing "International Payments" enabled on the Razorpay dashboard.
        // Razorpay expects amount in paise (1 INR = 100 paise).
        const razorpayAmount = Math.round(totalCost * 100);

        const order = await razorpay.orders.create({
            amount: razorpayAmount,
            currency: 'INR',    // always INR — international conversion is display-only
            receipt: `journey_${Date.now()}`,
            notes: {
                userId: session.user.id,
                source: source.name,
                destination: destination.name,
                displayCurrency: cur,
                displayAmount: convertedAmount.toString(),
                exchangeRate: exchangeRate.toString(),
            },
        });

        // Save journey to DB (totalCost stays in INR for internal accounting)
        const journey = await ActiveJourney.create({
            userId: session.user.id,
            source,
            destination,
            legs: processedLegs,
            totalCost,
            amountPaid: 0,
            amountDeducted: 0,
            refundAmount: 0,
            currency: cur,
            exchangeRate,
            razorpayOrderId: order.id,
            status: 'searching',
            currentLegIndex: 0,
        });

        return NextResponse.json({
            success: true,
            journeyId: journey._id.toString(),
            razorpayOrderId: order.id,
            razorpayKeyId: process.env.RAZORPAY_KEY_ID,
            amount: order.amount,
            currency: 'INR',    // Razorpay always charges INR
            displayCurrency: cur,
            exchangeRate,
            convertedAmount,
            originalAmountINR: totalCost,
            legs: processedLegs.map((l: any, i: number) => ({
                index: i,
                type: l.type,
                from: l.from,
                to: l.to,
                cost: l.cost,
                otp: ['auto', 'taxi', 'cab'].includes(l.type) ? l.otp : undefined,
            })),
        });
    } catch (error: any) {
        console.error('Journey create error:', error);
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}
