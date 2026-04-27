// GET /api/currency/rates — returns exchange rates relative to INR
import { NextResponse } from 'next/server';

// Supported currencies for international payments
// Rates are INR → <currency> (how many units of <currency> per 1 INR)
// These are approximate mid-market rates; replace with a live API for production.
const EXCHANGE_RATES: Record<string, { rate: number; symbol: string; name: string; flag: string }> = {
    INR: { rate: 1, symbol: '₹', name: 'Indian Rupee', flag: '🇮🇳' },
    USD: { rate: 0.012, symbol: '$', name: 'US Dollar', flag: '🇺🇸' },
    EUR: { rate: 0.011, symbol: '€', name: 'Euro', flag: '🇪🇺' },
    GBP: { rate: 0.0095, symbol: '£', name: 'British Pound', flag: '🇬🇧' },
    AED: { rate: 0.044, symbol: 'د.إ', name: 'UAE Dirham', flag: '🇦🇪' },
    SGD: { rate: 0.016, symbol: 'S$', name: 'Singapore Dollar', flag: '🇸🇬' },
    AUD: { rate: 0.018, symbol: 'A$', name: 'Australian Dollar', flag: '🇦🇺' },
    CAD: { rate: 0.016, symbol: 'C$', name: 'Canadian Dollar', flag: '🇨🇦' },
    JPY: { rate: 1.81, symbol: '¥', name: 'Japanese Yen', flag: '🇯🇵' },
    THB: { rate: 0.41, symbol: '฿', name: 'Thai Baht', flag: '🇹🇭' },
    MYR: { rate: 0.053, symbol: 'RM', name: 'Malaysian Ringgit', flag: '🇲🇾' },
};

export async function GET() {
    return NextResponse.json({
        success: true,
        baseCurrency: 'INR',
        rates: EXCHANGE_RATES,
        updatedAt: new Date().toISOString(),
    });
}
