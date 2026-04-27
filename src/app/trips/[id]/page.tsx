'use client';

import { useEffect, useMemo, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Toaster } from 'react-hot-toast';
import {
  ArrowLeft,
  Calendar,
  Users,
  MapPin,
  Sparkles,
  Wallet,
  Plane,
  Hotel,
  Utensils,
  Landmark,
  Save,
  Loader,
  Compass,
  Globe,
  Download,
  ChevronDown,
  ChevronUp,
  Map as MapIcon,
} from 'lucide-react';

import TransportFilter from '../../../components/trip/TransportFilter';
import TransportSelection from '../../../components/trip/TransportSelection';
import TouristSpotSelection from '../../../components/trip/TouristSpotSelection';
import ItineraryDisplay from '../../../components/trip/ItineraryDisplay';
import AIItineraryDisplay from '../../../components/trip/AIItineraryDisplay';

// Dynamic import for map (SSR incompatible)
const TripMap = dynamic(() => import('../../../components/trip/TripMap'), {
  ssr: false,
  loading: () => (
    <div
      className="rounded-xl h-[400px] flex items-center justify-center"
      style={{
        background: 'linear-gradient(135deg, #FDE4D5, #F5E6D3)',
        border: '2px solid #DFC9AD',
      }}
    >
      <div className="text-center">
        <div
          className="w-10 h-10 border-3 rounded-full animate-spin mx-auto mb-3"
          style={{ borderColor: '#DFC9AD', borderTopColor: '#C75B39' }}
        />
        <p className="text-sm font-medium" style={{ color: '#8B6D47' }}>
          Loading map...
        </p>
      </div>
    </div>
  ),
});

type ClassicPlannedDay = {
  day: number;
  totalHours: number;
  spots: Array<{ name: string; hours: number; category?: string; rating?: number }>;
};

export default function TripDetailsPage() {
  const params = useParams();
  const router = useRouter();

  const [tripData, setTripData] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  const [filteredTransport, setFilteredTransport] = useState<any[]>([]);
  const [selectedSpots, setSelectedSpots] = useState<string[]>([]);

  const [saving, setSaving] = useState(false);
  const [showMap, setShowMap] = useState(true);
  const [activeTab, setActiveTab] = useState<'ai' | 'classic' | 'transport' | 'spots'>('ai');
  const [isRegenerating, setIsRegenerating] = useState(false);

  // Classic plan state
  const [classicHoursPerDay, setClassicHoursPerDay] = useState<number>(6);
  const [classicSelectedSpots, setClassicSelectedSpots] = useState<string[]>([]);

  // ---------------------------
  // ✅ SAFE DERIVATIONS (no hook-order issues)
  // ---------------------------
  const safeAllTouristSpots = useMemo(() => {
    return Array.isArray(tripData?.allTouristSpots) ? tripData.allTouristSpots : [];
  }, [tripData?.allTouristSpots]);

  const safeTransportOptions = useMemo(() => {
    return Array.isArray(tripData?.transportOptions) ? tripData.transportOptions : [];
  }, [tripData?.transportOptions]);

  const safeStart = tripData?.startDate ? new Date(tripData.startDate) : null;
  const safeEnd = tripData?.endDate ? new Date(tripData.endDate) : null;

  const days = useMemo(() => {
    if (!safeStart || !safeEnd) return 0;
    return Math.ceil((safeEnd.getTime() - safeStart.getTime()) / (1000 * 60 * 60 * 24)) + 1;
  }, [safeStart?.getTime(), safeEnd?.getTime()]);

  // Build map markers
  const mapMarkers = useMemo(() => {
    return safeAllTouristSpots
      .filter((s: any) => s.coordinates?.lat && s.coordinates?.lng)
      .map((s: any) => ({
        lat: s.coordinates.lat,
        lng: s.coordinates.lng,
        title: s.name,
        type: 'spot' as const,
        isSelected: selectedSpots.includes(s.name),
        description: `${s.category} • ⭐ ${s.rating}`,
      }));
  }, [safeAllTouristSpots, selectedSpots]);

  // Source/destination coords from DB (geocoded at plan time)
  const srcCoords =
    tripData?.sourceCoords?.lat && tripData?.sourceCoords?.lng
      ? { lat: tripData.sourceCoords.lat, lng: tripData.sourceCoords.lng }
      : null;

  const dstCoords =
    tripData?.destCoords?.lat && tripData?.destCoords?.lng
      ? { lat: tripData.destCoords.lat, lng: tripData.destCoords.lng }
      : null;

  const tabs = useMemo(() => {
    const list = [
      { id: 'ai', label: 'AI Itinerary', icon: Sparkles, show: true },
      { id: 'spots', label: 'Tourist Spots', icon: MapPin, show: safeAllTouristSpots.length > 0 },
      { id: 'transport', label: 'Transport', icon: Plane, show: safeTransportOptions.length > 0 },
      { id: 'classic', label: 'Classic Plan', icon: Calendar, show: true },
    ];
    return list.filter(t => t.show);
  }, [safeAllTouristSpots.length, safeTransportOptions.length]);

  // Classic plan: show ALL tourist spots returned by the same API (tripData.allTouristSpots)
  const classicAllSpots: Array<any> = useMemo(() => {
    return safeAllTouristSpots.slice().sort((a: any, b: any) => (b.rating || 0) - (a.rating || 0));
  }, [safeAllTouristSpots]);

  const classicPlannedDays: ClassicPlannedDay[] = useMemo(() => {
    if (!days) return [];

    const perSpotHours = (spot: any) => {
      // Use API-provided field if exists; else heuristic
      if (typeof spot.durationHours === 'number') return Math.max(0.5, Math.min(spot.durationHours, 6));
      if (spot.category?.toLowerCase()?.includes('museum')) return 2;
      if (spot.category?.toLowerCase()?.includes('park')) return 1.5;
      if (spot.category?.toLowerCase()?.includes('temple')) return 1.5;
      return 2;
    };

    // Preserve user-selected ordering as selected list order (not rating order)
    // but still pull details from classicAllSpots list
    const byName = new Map(classicAllSpots.map(s => [s.name, s]));
    const selected = classicSelectedSpots.map(n => byName.get(n)).filter(Boolean) as any[];

    const result: ClassicPlannedDay[] = Array.from({ length: days }, (_, i) => ({
      day: i + 1,
      totalHours: 0,
      spots: [],
    }));

    let dayIndex = 0;
    for (const spot of selected) {
      if (dayIndex >= days) break;

      const hours = perSpotHours(spot);
      if (result[dayIndex].totalHours + hours > classicHoursPerDay) {
        dayIndex += 1;
        if (dayIndex >= days) break;
      }

      result[dayIndex].spots.push({
        name: spot.name,
        hours,
        category: spot.category,
        rating: spot.rating,
      });
      result[dayIndex].totalHours += hours;
    }

    return result;
  }, [days, classicAllSpots, classicSelectedSpots, classicHoursPerDay]);

  const classicOverflowCount = useMemo(() => {
    const plannedCount = classicPlannedDays.reduce((acc, d) => acc + d.spots.length, 0);
    return Math.max(0, classicSelectedSpots.length - plannedCount);
  }, [classicSelectedSpots.length, classicPlannedDays]);

  const handleClassicToggleSpot = (spotName: string) => {
    setClassicSelectedSpots(prev => (prev.includes(spotName) ? prev.filter(s => s !== spotName) : [...prev, spotName]));
  };

  // ---------------------------
  // Existing handlers
  // ---------------------------
  const handleRegenerateAI = async () => {
    if (!params.id) return;
    setIsRegenerating(true);
    try {
      const res = await fetch(`/api/trips/${params.id}/regenerate`, { method: 'POST' });
      const data = await res.json();
      if (data.success) {
        setTripData((prev: any) => ({
          ...prev,
          aiItinerary: data.aiItinerary,
          aiTips: data.aiTips,
          aiSummary: data.aiSummary,
        }));
      } else {
        console.error('Regeneration failed:', data.error);
      }
    } catch (e) {
      console.error('Error regenerating AI itinerary:', e);
    } finally {
      setIsRegenerating(false);
    }
  };

  const generateTripPDF = (trip: any) => {
    const doc = new jsPDF();

    doc.setFontSize(22);
    doc.setTextColor(199, 91, 57);
    doc.text('🌍 Trip Itinerary', 105, 20, { align: 'center' });

    doc.setFontSize(12);
    doc.setTextColor(61, 43, 31);
    doc.text(`${trip.source} → ${trip.destination}`, 105, 30, { align: 'center' });

    doc.setFontSize(11);
    doc.setTextColor(0, 0, 0);
    let y = 45;

    doc.text(
      `📅 Dates: ${new Date(trip.startDate).toLocaleDateString()} - ${new Date(trip.endDate).toLocaleDateString()}`,
      20,
      y
    );
    doc.text(`👥 Travelers: ${trip.travelers}`, 20, y + 8);
    doc.text(
      `🎯 Style: ${trip.preferences?.travelStyle || 'N/A'} | Pace: ${trip.preferences?.pacePreference || 'N/A'}`,
      20,
      y + 16
    );

    if (trip.aiItinerary?.length > 0) {
      y += 30;
      doc.setFontSize(14);
      doc.setTextColor(199, 91, 57);
      doc.text('📋 AI-Powered Itinerary', 20, y);

      trip.aiItinerary.forEach((day: any) => {
        y += 10;
        if (y > 270) {
          doc.addPage();
          y = 20;
        }
        doc.setFontSize(12);
        doc.setTextColor(61, 43, 31);
        doc.text(`Day ${day.day}: ${day.theme}`, 20, y);

        const actData = day.activities.map((a: any) => [a.time, a.title, a.duration, a.cost ? `₹${a.cost}` : '-']);

        autoTable(doc, {
          startY: y + 4,
          head: [['Time', 'Activity', 'Duration', 'Cost']],
          body: actData,
          theme: 'grid',
          headStyles: { fillColor: [199, 91, 57] },
          styles: { fontSize: 9 },
          margin: { left: 22 },
        });

        y = (doc as any).lastAutoTable.finalY + 5;
      });
    }

    if (y > 250) {
      doc.addPage();
      y = 20;
    }
    y += 10;
    doc.setFontSize(14);
    doc.setTextColor(199, 91, 57);
    doc.text('💰 Cost Summary', 20, y);

    const costs = trip.costs || {};
    autoTable(doc, {
      startY: y + 4,
      body: [
        ['Transport', `₹${costs.transport || 0}`],
        ['Accommodation', `₹${costs.accommodation || 0}`],
        ['Food', `₹${costs.food || 0}`],
        ['Attractions', `₹${costs.attractions || 0}`],
        ['TOTAL', `₹${costs.total || 0}`],
      ],
      theme: 'plain',
      styles: { fontSize: 11 },
      columnStyles: { 0: { fontStyle: 'bold' }, 1: { halign: 'right', fontStyle: 'bold' } },
    });

    doc.save(`trip-${trip.source}-to-${trip.destination}.pdf`);
  };

  //  NEW: Classic plan PDF generator (same format, replaces itinerary section)
  const generateClassicPlanPDF = (trip: any, planDays: ClassicPlannedDay[]) => {
    const doc = new jsPDF();

    doc.setFontSize(22);
    doc.setTextColor(199, 91, 57);
    doc.text('🌍 Trip Itinerary', 105, 20, { align: 'center' });

    doc.setFontSize(12);
    doc.setTextColor(61, 43, 31);
    doc.text(`${trip.source} → ${trip.destination}`, 105, 30, { align: 'center' });

    doc.setFontSize(11);
    doc.setTextColor(0, 0, 0);
    let y = 45;

    doc.text(
      `📅 Dates: ${new Date(trip.startDate).toLocaleDateString()} - ${new Date(trip.endDate).toLocaleDateString()}`,
      20,
      y
    );
    doc.text(`👥 Travelers: ${trip.travelers}`, 20, y + 8);
    doc.text(
      `🎯 Style: ${trip.preferences?.travelStyle || 'N/A'} | Pace: ${trip.preferences?.pacePreference || 'N/A'}`,
      20,
      y + 16
    );

    // Itinerary section (Classic)
    y += 30;
    doc.setFontSize(14);
    doc.setTextColor(199, 91, 57);
    doc.text('📋 Classic Plan Itinerary', 20, y);

    const rows: Array<[string, string, string, string]> = [];
    planDays.forEach(d => {
      if (!d.spots?.length) {
        rows.push([`Day ${d.day}`, '-', '—', '—']);
        return;
      }
      d.spots.forEach((s, idx) => {
        rows.push([
          idx === 0 ? `Day ${d.day}` : '',
          s.name,
          `${Math.round((s.hours || 0) * 10) / 10} hrs`,
          typeof s.rating === 'number' ? `⭐ ${s.rating}` : '-',
        ]);
      });
    });

    autoTable(doc, {
      startY: y + 4,
      head: [['Day', 'Spot', 'Planned Time', 'Rating']],
      body: rows.length ? rows : [['-', 'No spots selected', '-', '-']],
      theme: 'grid',
      headStyles: { fillColor: [199, 91, 57] },
      styles: { fontSize: 9 },
      margin: { left: 22 },
      columnStyles: {
        0: { cellWidth: 22 },
        1: { cellWidth: 105 },
        2: { cellWidth: 30, halign: 'right' },
        3: { cellWidth: 22, halign: 'right' },
      },
    });

    y = (doc as any).lastAutoTable.finalY + 8;

    // Cost Summary (same as AI PDF)
    if (y > 250) {
      doc.addPage();
      y = 20;
    }

    doc.setFontSize(14);
    doc.setTextColor(199, 91, 57);
    doc.text('💰 Cost Summary', 20, y);

    const costs = trip.costs || {};
    autoTable(doc, {
      startY: y + 4,
      body: [
        ['Transport', `₹${costs.transport || 0}`],
        ['Accommodation', `₹${costs.accommodation || 0}`],
        ['Food', `₹${costs.food || 0}`],
        ['Attractions', `₹${costs.attractions || 0}`],
        ['TOTAL', `₹${costs.total || 0}`],
      ],
      theme: 'plain',
      styles: { fontSize: 11 },
      columnStyles: { 0: { fontStyle: 'bold' }, 1: { halign: 'right', fontStyle: 'bold' } },
    });

    doc.save(`classic-plan-${trip.source}-to-${trip.destination}.pdf`);
  };

  const fetchTripDetails = async () => {
    try {
      const response = await fetch(`/api/trips/${params.id}`);
      const data = await response.json();

      if (!response.ok) {
        setError(data.error || 'Failed to load trip');
        setIsLoading(false);
        return;
      }

      setTripData(data.trip);
      setFilteredTransport(data.trip.transportOptions || []);
      setSelectedSpots(data.trip.selectedTouristSpots || []);
      setClassicSelectedSpots(data.trip.selectedTouristSpots || []);

      if (data.trip.aiItinerary?.length > 0) setActiveTab('ai');
      else if (data.trip.itinerary?.length > 0) setActiveTab('classic');

      if (!data.trip.sourceCoords?.lat || !data.trip.destCoords?.lat) {
        try {
          const geocode = async (city: string) => {
            const res = await fetch(
              `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(city + ', India')}&format=json&limit=1`
            );
            const results = await res.json();
            if (results?.[0]) return { lat: parseFloat(results[0].lat), lng: parseFloat(results[0].lon) };
            return null;
          };
          const [src, dst] = await Promise.all([
            !data.trip.sourceCoords?.lat ? geocode(data.trip.source) : Promise.resolve(null),
            !data.trip.destCoords?.lat ? geocode(data.trip.destination) : Promise.resolve(null),
          ]);
          setTripData((prev: any) => ({
            ...prev,
            sourceCoords: src || prev.sourceCoords,
            destCoords: dst || prev.destCoords,
          }));
        } catch {
          // ignore
        }
      }
    } catch {
      setError('Failed to load trip details');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (params.id) fetchTripDetails();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.id]);

  const handleFilterChange = (filters: any) => {
    if (!tripData || !tripData.transportOptions) return;
    let filtered = [...tripData.transportOptions];
    if (filters.budget) filtered = filtered.filter((opt: any) => opt.price * 2 * tripData.travelers <= filters.budget);
    if (filters.modes?.length > 0) filtered = filtered.filter((opt: any) => filters.modes.includes(opt.mode));
    if (filters.maxDuration) filtered = filtered.filter((opt: any) => opt.duration <= filters.maxDuration);
    if (filters.sortBy === 'price') filtered.sort((a: any, b: any) => a.price - b.price);
    else if (filters.sortBy === 'duration') filtered.sort((a: any, b: any) => a.duration - b.duration);
    setFilteredTransport(filtered);
  };

  const handleSelectTransport = async (option: any) => {
    try {
      const res = await fetch(`/api/trips/${params.id}/transport`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ transportOption: option }),
      });
      const data = await res.json();
      if (data.success) setTripData({ ...tripData, selectedTransport: option, costs: data.costs });
    } catch (e) {
      console.error('Error selecting transport:', e);
    }
  };

  const handleDeselectTransport = async () => {
    try {
      const res = await fetch(`/api/trips/${params.id}/transport`, { method: 'DELETE' });
      const data = await res.json();
      if (data.success) setTripData({ ...tripData, selectedTransport: null, costs: data.costs });
    } catch (e) {
      console.error('Error deselecting transport:', e);
    }
  };

  const handleToggleSpot = async (spotName: string) => {
    const newSelected = selectedSpots.includes(spotName) ? selectedSpots.filter(s => s !== spotName) : [...selectedSpots, spotName];
    try {
      const res = await fetch(`/api/trips/${params.id}/spots`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ selectedSpots: newSelected }),
      });
      const data = await res.json();
      if (data.success) {
        setSelectedSpots(newSelected);
        setTripData({ ...tripData, selectedTouristSpots: newSelected, itinerary: data.itinerary, costs: data.costs });
      }
    } catch (e) {
      console.error('Error updating spots:', e);
    }
  };

  const handleSaveTrip = async () => {
    try {
      setSaving(true);
      const response = await fetch(`/api/trips/${params.id}/save`, { method: 'POST' });
      if (!response.ok) throw new Error('Failed to save trip');
      const data = await response.json();

      generateTripPDF(data.trip || tripData);
      router.push('/dashboard');
    } catch (e) {
      console.error('Error saving trip:', e);
    } finally {
      setSaving(false);
    }
  };

  // ---------------------------
  // CONDITIONAL RETURNS (after hooks)
  // ---------------------------
  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: 'linear-gradient(135deg, #FDF6ED, #F5E6D3, #FDE4D5)' }}>
        <div className="text-center">
          <div className="w-16 h-16 rounded-full animate-spin mx-auto mb-4" style={{ border: '4px solid #DFC9AD', borderTopColor: '#C75B39' }} />
          <p className="font-semibold text-lg" style={{ color: '#3D2B1F' }}>
            Planning your trip...
          </p>
          <p className="text-sm mt-1" style={{ color: '#8B6D47' }}>
            AI is crafting the perfect itinerary
          </p>
        </div>
      </div>
    );
  }

  if (error || !tripData) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4" style={{ background: 'linear-gradient(135deg, #FDF6ED, #F5E6D3)' }}>
        <div className="text-center max-w-md p-8 rounded-2xl shadow-xl" style={{ background: 'white', border: '2px solid #DFC9AD' }}>
          <div className="text-5xl mb-4">😔</div>
          <h2 className="text-2xl font-bold mb-2" style={{ color: '#3D2B1F' }}>
            Trip Not Found
          </h2>
          <p className="mb-6" style={{ color: '#8B6D47' }}>
            {error || 'Unable to load trip details'}
          </p>
          <button
            onClick={() => router.push('/dashboard')}
            className="px-6 py-2.5 rounded-xl text-white font-medium transition-all hover:shadow-lg"
            style={{ background: 'linear-gradient(135deg, #C75B39, #E8842A)' }}
          >
            Back to Dashboard
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen py-6" style={{ background: 'linear-gradient(135deg, #FDF6ED, #F5E6D3, #FDE4D5)' }}>
      <Toaster position="top-right" />
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="mb-6">
          <button
            onClick={() => router.push('/dashboard')}
            className="mb-4 flex items-center gap-2 font-medium transition-colors hover:opacity-80"
            style={{ color: '#C75B39' }}
          >
            <ArrowLeft className="h-5 w-5" /> Back to Dashboard
          </button>

          <div className="rounded-2xl p-6 shadow-lg" style={{ background: 'white', border: '2px solid #DFC9AD' }}>
            <div className="flex items-center justify-between mb-3 flex-wrap gap-3">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl flex items-center justify-center" style={{ background: 'linear-gradient(135deg, #C75B39, #E8842A)' }}>
                  <Globe className="h-6 w-6 text-white" />
                </div>
                <div>
                  <h1 className="text-2xl sm:text-3xl font-bold" style={{ color: '#3D2B1F' }}>
                    {tripData.source} → {tripData.destination}
                  </h1>
                  {tripData.aiSummary && (
                    <p className="text-sm mt-0.5 max-w-xl" style={{ color: '#8B6D47' }}>
                      {tripData.aiSummary}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex gap-2">
                <button
                  onClick={() => generateTripPDF(tripData)}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-xl font-medium text-sm transition-all hover:shadow-md"
                  style={{ background: '#FDF6ED', border: '2px solid #DFC9AD', color: '#3D2B1F' }}
                >
                  <Download className="h-4 w-4" /> PDF
                </button>
                <button
                  onClick={handleSaveTrip}
                  disabled={saving}
                  className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-white font-medium text-sm transition-all hover:shadow-lg disabled:opacity-50"
                  style={{ background: 'linear-gradient(135deg, #C75B39, #E8842A)' }}
                >
                  {saving ? (
                    <>
                      <Loader className="h-4 w-4 animate-spin" /> Saving...
                    </>
                  ) : (
                    <>
                      <Save className="h-4 w-4" /> Save Trip
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Trip Info Badges */}
            <div className="flex flex-wrap gap-3 mt-2">
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium" style={{ background: '#FDF6ED', color: '#3D2B1F' }}>
                <Calendar className="h-3.5 w-3.5" style={{ color: '#C75B39' }} />
                {new Date(tripData.startDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} -{' '}
                {new Date(tripData.endDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
              </div>

              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium" style={{ background: '#FDF6ED', color: '#3D2B1F' }}>
                <MapPin className="h-3.5 w-3.5" style={{ color: '#C75B39' }} /> {days} days
              </div>

              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium" style={{ background: '#FDF6ED', color: '#3D2B1F' }}>
                <Users className="h-3.5 w-3.5" style={{ color: '#C75B39' }} /> {tripData.travelers} traveler{tripData.travelers > 1 ? 's' : ''}
              </div>

              {tripData.preferences?.travelStyle && (
                <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium" style={{ background: '#FDF6ED', color: '#3D2B1F' }}>
                  <Compass className="h-3.5 w-3.5" style={{ color: '#C75B39' }} /> {tripData.preferences.travelStyle}
                </div>
              )}

              {tripData.preferences?.budgetType && (
                <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium" style={{ background: '#FDF6ED', color: '#3D2B1F' }}>
                  <Wallet className="h-3.5 w-3.5" style={{ color: '#C75B39' }} /> {tripData.preferences.budgetType}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Interactive Map */}
        <div className="mb-6">
          <button
            onClick={() => setShowMap(!showMap)}
            className="flex items-center gap-2 mb-3 font-semibold text-sm transition-all"
            style={{ color: '#3D2B1F' }}
          >
            <MapIcon className="h-4 w-4" style={{ color: '#C75B39' }} />
            Trip Map
            {showMap ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>

          {showMap && (
            <TripMap
              key={`map-${srcCoords?.lat || 'nosrc'}-${dstCoords?.lat || 'nodst'}-${mapMarkers.length}`}
              markers={mapMarkers}
              source={srcCoords ? { ...srcCoords, name: tripData.source } : undefined}
              destination={dstCoords ? { ...dstCoords, name: tripData.destination } : undefined}
              height="420px"
            />
          )}
        </div>

        {/* Cost Summary */}
        {tripData.costs && (
          <div className="rounded-2xl p-6 shadow-lg mb-6" style={{ background: 'white', border: '2px solid #DFC9AD' }}>
            <div className="flex items-center gap-2 mb-5">
              <Wallet className="h-5 w-5" style={{ color: '#C75B39' }} />
              <h2 className="text-xl font-bold" style={{ color: '#3D2B1F' }}>
                Cost Breakdown
              </h2>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
              {[
                { icon: Plane, label: 'Transport', value: tripData.costs.transport, color: '#5BA4CF', bg: 'rgba(91, 164, 207, 0.1)' },
                { icon: Hotel, label: 'Accommodation', value: tripData.costs.accommodation, color: '#7B4F91', bg: 'rgba(123, 79, 145, 0.1)' },
                { icon: Utensils, label: 'Food', value: tripData.costs.food, color: '#E8842A', bg: 'rgba(232, 132, 42, 0.1)' },
                { icon: Landmark, label: 'Attractions', value: tripData.costs.attractions, color: '#40C9B0', bg: 'rgba(64, 201, 176, 0.1)' },
              ].map(({ icon: Icon, label, value, color, bg }) => (
                <div key={label} className="rounded-xl p-4" style={{ background: bg }}>
                  <Icon className="h-5 w-5 mb-2" style={{ color }} />
                  <p className="text-xs mb-1" style={{ color: '#8B6D47' }}>
                    {label}
                  </p>
                  <p className="text-xl font-bold" style={{ color: '#3D2B1F' }}>
                    ₹{(value || 0).toLocaleString()}
                  </p>
                </div>
              ))}

              <div className="rounded-xl p-4 text-white" style={{ background: 'linear-gradient(135deg, #C75B39, #E8842A)' }}>
                <Sparkles className="h-5 w-5 mb-2 text-white" />
                <p className="text-xs text-white/80 mb-1">TOTAL</p>
                <p className="text-2xl font-bold">₹{(tripData.costs.total || 0).toLocaleString()}</p>
              </div>
            </div>
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="flex gap-2 mb-6 overflow-x-auto pb-2">
          {tabs.map(tab => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl font-semibold text-sm whitespace-nowrap transition-all duration-200"
                style={{
                  background: activeTab === tab.id ? 'linear-gradient(135deg, #C75B39, #E8842A)' : 'white',
                  color: activeTab === tab.id ? 'white' : '#3D2B1F',
                  border: `2px solid ${activeTab === tab.id ? 'transparent' : '#DFC9AD'}`,
                }}
              >
                <Icon className="h-4 w-4" /> {tab.label}
              </button>
            );
          })}
        </div>

        {/* Tab Content */}
        {activeTab === 'ai' && (
          <AIItineraryDisplay
            itinerary={tripData.aiItinerary || []}
            tips={tripData.aiTips || []}
            summary={tripData.aiSummary || ''}
            spots={safeAllTouristSpots}
            tripId={params.id as string}
            destination={tripData.destination}
            onRegenerate={handleRegenerateAI}
            isRegenerating={isRegenerating}
          />
        )}

        {activeTab === 'spots' && safeAllTouristSpots.length > 0 && (
          <TouristSpotSelection spots={safeAllTouristSpots} selectedSpots={selectedSpots} onToggleSpot={handleToggleSpot} maxDays={days} />
        )}

        {activeTab === 'transport' && safeTransportOptions.length > 0 && (
          <div className="grid lg:grid-cols-4 gap-6">
            <div className="lg:col-span-1">
              <TransportFilter onFilterChange={handleFilterChange} />
            </div>
            <div className="lg:col-span-3">
              <TransportSelection
                options={filteredTransport}
                selectedTransport={tripData.selectedTransport || null}
                onSelect={handleSelectTransport}
                onDeselect={handleDeselectTransport}
                travelers={tripData.travelers}
              />
            </div>
          </div>
        )}

        {activeTab === 'classic' && (
          <div className="grid lg:grid-cols-5 gap-6">
            {/* Left: controls + spot list */}
            <div className="lg:col-span-2">
              <div className="rounded-2xl p-6 shadow-lg mb-6" style={{ background: 'white', border: '2px solid #DFC9AD' }}>
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-2">
                    <Calendar className="h-5 w-5" style={{ color: '#C75B39' }} />
                    <h2 className="text-xl font-bold" style={{ color: '#3D2B1F' }}>
                      Classic Plan Builder
                    </h2>
                  </div>

                  {/* ✅ Classic tab PDF button */}
                  <button
                    onClick={() => generateClassicPlanPDF(tripData, classicPlannedDays)}
                    className="flex items-center gap-2 px-4 py-2.5 rounded-xl font-medium text-sm transition-all hover:shadow-md"
                    style={{ background: '#FDF6ED', border: '2px solid #DFC9AD', color: '#3D2B1F' }}
                  >
                    <Download className="h-4 w-4" /> Classic PDF
                  </button>

                  <div className="flex items-center gap-2">
                    <label className="text-sm font-semibold" style={{ color: '#3D2B1F' }}>
                      Hours/day
                    </label>
                    <select
                      value={classicHoursPerDay}
                      onChange={e => setClassicHoursPerDay(parseInt(e.target.value, 10))}
                      className="px-3 py-2 rounded-xl text-sm font-medium outline-none"
                      style={{ background: '#FDF6ED', border: '2px solid #DFC9AD', color: '#3D2B1F' }}
                    >
                      {Array.from({ length: 11 }, (_, i) => i + 2).map(h => (
                        <option key={h} value={h}>
                          {h} hrs
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <p className="text-sm mt-2" style={{ color: '#8B6D47' }}>
                  Select tourist spots in <span className="font-semibold">{tripData.destination}</span>. We’ll auto-fit them into{' '}
                  <span className="font-semibold">{days}</span> day{days > 1 ? 's' : ''} (won’t exceed your trip days).
                </p>

                {classicOverflowCount > 0 && (
                  <div
                    className="mt-4 rounded-xl p-4 text-sm"
                    style={{
                      background: 'rgba(232, 132, 42, 0.12)',
                      border: '1px solid rgba(232, 132, 42, 0.35)',
                      color: '#3D2B1F',
                    }}
                  >
                    You selected more spots than can fit in {days} days at {classicHoursPerDay} hrs/day. Extra spots not scheduled:{' '}
                    <span className="font-bold">{classicOverflowCount}</span>.
                  </div>
                )}
              </div>

              <div className="rounded-2xl p-6 shadow-lg" style={{ background: 'white', border: '2px solid #DFC9AD' }}>
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <MapPin className="h-5 w-5" style={{ color: '#C75B39' }} />
                    <h3 className="text-lg font-bold" style={{ color: '#3D2B1F' }}>
                      All Tourist Spots
                    </h3>
                  </div>

                  <div className="text-xs font-semibold px-3 py-1.5 rounded-lg" style={{ background: '#FDF6ED', border: '1px solid #DFC9AD', color: '#3D2B1F' }}>
                    Selected: {classicSelectedSpots.length}
                  </div>
                </div>

                {classicAllSpots.length === 0 ? (
                  <div className="rounded-xl p-10 text-center" style={{ background: '#FDF6ED', border: '2px dashed #DFC9AD' }}>
                    <p className="font-semibold" style={{ color: '#3D2B1F' }}>
                      No spots found
                    </p>
                    <p className="text-sm mt-1" style={{ color: '#8B6D47' }}>
                      The trip API didn’t return tourist spots for this destination.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3 max-h-[560px] overflow-auto pr-1">
                    {classicAllSpots.map((spot: any) => {
                      const checked = classicSelectedSpots.includes(spot.name);
                      return (
                        <label
                          key={spot.name}
                          className="flex items-start gap-3 p-4 rounded-xl cursor-pointer transition-all"
                          style={{
                            background: checked ? 'rgba(199, 91, 57, 0.08)' : '#FDF6ED',
                            border: `2px solid ${checked ? 'rgba(199, 91, 57, 0.35)' : '#DFC9AD'}`,
                          }}
                        >
                          <input type="checkbox" checked={checked} onChange={() => handleClassicToggleSpot(spot.name)} className="mt-1" />
                          <div className="min-w-0">
                            <div className="flex items-center justify-between gap-3">
                              <p className="font-bold truncate" style={{ color: '#3D2B1F' }}>
                                {spot.name}
                              </p>
                              {typeof spot.rating === 'number' && (
                                <span className="text-xs font-semibold px-2 py-1 rounded-lg" style={{ background: 'white', border: '1px solid #DFC9AD', color: '#3D2B1F' }}>
                                  ⭐ {spot.rating}
                                </span>
                              )}
                            </div>
                            <p className="text-xs mt-1" style={{ color: '#8B6D47' }}>
                              {spot.category || 'Tourist spot'}
                            </p>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Right: day-by-day plan */}
            <div className="lg:col-span-3">
              <div className="rounded-2xl p-6 shadow-lg" style={{ background: 'white', border: '2px solid #DFC9AD' }}>
                <div className="flex items-center justify-between flex-wrap gap-3 mb-3">
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-5 w-5" style={{ color: '#C75B39' }} />
                    <h3 className="text-lg font-bold" style={{ color: '#3D2B1F' }}>
                      Your Classic Day Plan
                    </h3>
                  </div>
                  <div className="text-xs font-semibold px-3 py-1.5 rounded-lg" style={{ background: '#FDF6ED', border: '1px solid #DFC9AD', color: '#3D2B1F' }}>
                    Limit: {classicHoursPerDay} hrs/day • {days} days
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-4">
                  {classicPlannedDays.map(d => (
                    <div key={d.day} className="rounded-2xl p-5" style={{ background: '#FDF6ED', border: '2px solid #DFC9AD' }}>
                      <div className="flex items-center justify-between mb-2">
                        <p className="font-extrabold" style={{ color: '#3D2B1F' }}>
                          Day {d.day}
                        </p>
                        <p className="text-xs font-semibold px-2.5 py-1 rounded-lg" style={{ background: 'white', border: '1px solid #DFC9AD', color: '#3D2B1F' }}>
                          {Math.round(d.totalHours * 10) / 10} / {classicHoursPerDay} hrs
                        </p>
                      </div>

                      {d.spots.length === 0 ? (
                        <p className="text-sm" style={{ color: '#8B6D47' }}>
                          No spots scheduled.
                        </p>
                      ) : (
                        <ul className="space-y-2 mt-3">
                          {d.spots.map(s => (
                            <li key={`${d.day}-${s.name}`} className="rounded-xl px-3 py-2" style={{ background: 'white', border: '1px solid #DFC9AD' }}>
                              <div className="flex items-center justify-between gap-3">
                                <p className="text-sm font-bold truncate" style={{ color: '#3D2B1F' }}>
                                  {s.name}
                                </p>
                                <p className="text-xs font-semibold" style={{ color: '#8B6D47' }}>
                                  ~{Math.round(s.hours * 10) / 10}h
                                </p>
                              </div>
                              {(s.category || typeof s.rating === 'number') && (
                                <p className="text-xs mt-1" style={{ color: '#8B6D47' }}>
                                  {s.category ? s.category : 'Spot'}
                                  {typeof s.rating === 'number' ? ` • ⭐ ${s.rating}` : ''}
                                </p>
                              )}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  ))}
                </div>

                <div className="mt-6 text-sm" style={{ color: '#8B6D47' }}>
                  Tip: Increase hours/day to fit more spots, or deselect some spots.
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Keep your existing classic/itinerary component usage if needed */}
        {activeTab !== 'classic' && tripData.itinerary?.length > 0 && activeTab === 'classic' && <ItineraryDisplay itinerary={tripData.itinerary} />}

        <div className="h-12" />
      </div>
    </div>
  );
}