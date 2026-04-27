// POST /api/journey/cancel — customer cancels the journey with partial refund
// Refunds are issued in the same currency the payment was made in
import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '../../auth/[...nextauth]/route';
import dbConnect from '../../../../lib/mongodb';
import ActiveJourney from '../../../../models/ActiveJourney';
import Razorpay from 'razorpay';

const razorpay = new Razorpay({
    key_id: process.env.RAZORPAY_KEY_ID!,
    key_secret: process.env.RAZORPAY_KEY_SECRET!,
});

// Currency symbol lookup
const CURRENCY_SYMBOLS: Record<string, string> = {
    INR: '₹', USD: '$', EUR: '€', GBP: '£', AED: 'د.إ',
    SGD: 'S$', AUD: 'A$', CAD: 'C$', JPY: '¥', THB: '฿', MYR: 'RM',
};

// Zero-decimal currencies
const ZERO_DECIMAL_CURRENCIES = ['JPY'];

export async function POST(req: NextRequest) {
    try {
        const session = await getServerSession(authOptions);
        if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

        await dbConnect();

        const { journeyId, reason } = await req.json();

        const journey = await ActiveJourney.findById(journeyId);
        if (!journey || journey.userId !== session.user.id) {
            return NextResponse.json({ error: 'Journey not found' }, { status: 404 });
        }

        if (journey.status === 'completed' || journey.status === 'cancelled') {
            return NextResponse.json({ error: 'Journey already ended' }, { status: 400 });
        }

        const refundAmountINR = journey.totalCost - journey.amountDeducted;
        const currency = journey.currency || 'INR';
        const exchangeRate = journey.exchangeRate || 1;

        // Convert refund to the payment currency
        const refundInPaymentCurrency = currency === 'INR'
            ? refundAmountINR
            : +(refundAmountINR * exchangeRate).toFixed(2);

        // Issue Razorpay refund if payment was made
        if (journey.razorpayPaymentId && refundAmountINR > 0) {
            try {
                const refundAmountSmallest = ZERO_DECIMAL_CURRENCIES.includes(currency)
                    ? Math.round(refundInPaymentCurrency)
                    : Math.round(refundInPaymentCurrency * 100);

                await razorpay.payments.refund(journey.razorpayPaymentId, {
                    amount: refundAmountSmallest,
                    notes: { reason: reason || 'Customer cancelled', journeyId: journeyId.toString() },
                });
            } catch (refundErr: any) {
                console.error('Refund error:', refundErr.message);
                // We still cancel but log refund failure
            }
        }

        journey.status = 'cancelled';
        journey.cancelledAt = new Date();
        journey.cancelReason = reason || 'Customer cancelled';
        journey.refundAmount = refundAmountINR;
        await journey.save();

        const sym = CURRENCY_SYMBOLS[currency] || currency;
        const displayRefund = currency === 'INR' ? refundAmountINR : refundInPaymentCurrency;

        return NextResponse.json({
            success: true,
            refundAmount: refundAmountINR,
            refundAmountDisplay: displayRefund,
            currency,
            message: `Journey cancelled. ${sym}${displayRefund.toFixed(currency === 'JPY' ? 0 : 2)} will be refunded to your account within 5-7 working days.`,
        });
    } catch (error: any) {
        console.error('Cancel journey error:', error);
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}
