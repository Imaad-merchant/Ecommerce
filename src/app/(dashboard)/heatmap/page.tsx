'use client';

import { useState } from 'react';
import AudienceHeatmap from '@/components/charts/audience-heatmap';

const campaigns = [
  'All Campaigns',
  'Summer Collection',
  'Back to School',
  'New Arrivals Q3',
  'Retargeting - Cart',
];

export default function HeatmapPage() {
  const [selectedCampaign, setSelectedCampaign] = useState(campaigns[0]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-surface-900">Audience Heatmap</h2>
          <p className="mt-1 text-sm text-surface-800/60">
            ROAS performance by age group and gender
          </p>
        </div>
        <select
          value={selectedCampaign}
          onChange={(e) => setSelectedCampaign(e.target.value)}
          className="input w-auto"
        >
          {campaigns.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
      </div>

      <AudienceHeatmap campaignLabel={selectedCampaign} />

      {/* Insights */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="card">
          <p className="text-sm text-surface-800/60">Best Segment</p>
          <p className="mt-1 text-lg font-bold text-green-600">Female 25-34</p>
          <p className="text-xs text-surface-800/40">4.6x ROAS</p>
        </div>
        <div className="card">
          <p className="text-sm text-surface-800/60">Worst Segment</p>
          <p className="mt-1 text-lg font-bold text-red-500">Male 55-64</p>
          <p className="text-xs text-surface-800/40">1.5x ROAS</p>
        </div>
        <div className="card">
          <p className="text-sm text-surface-800/60">Highest Opportunity</p>
          <p className="mt-1 text-lg font-bold text-brand-600">Male 35-44</p>
          <p className="text-xs text-surface-800/40">4.2x ROAS, low spend share</p>
        </div>
      </div>
    </div>
  );
}
