import {
  Plus,
  Play,
  Pause,
  MoreHorizontal,
  TrendingUp,
  TrendingDown,
  ArrowUpRight,
} from 'lucide-react';

const DEMO_CAMPAIGNS = [
  { id: '1', name: 'Summer Collection 2024', status: 'ACTIVE', objective: 'CONVERSIONS', dailyBudget: 150, spendToday: 87.43, roas: 4.21, impressions: 12450, clicks: 342, conversions: 18, trend: 'up' as const },
  { id: '2', name: 'Spring Clearance Sale', status: 'ACTIVE', objective: 'CATALOG_SALES', dailyBudget: 200, spendToday: 156.21, roas: 2.87, impressions: 28340, clicks: 876, conversions: 31, trend: 'up' as const },
  { id: '3', name: 'New Arrivals - Accessories', status: 'ACTIVE', objective: 'CONVERSIONS', dailyBudget: 75, spendToday: 52.18, roas: 1.45, impressions: 8920, clicks: 198, conversions: 5, trend: 'down' as const },
  { id: '4', name: 'Brand Awareness Push', status: 'PAUSED', objective: 'BRAND_AWARENESS', dailyBudget: 100, spendToday: 0, roas: 0, impressions: 0, clicks: 0, conversions: 0, trend: 'neutral' as const },
  { id: '5', name: 'Retargeting - Cart Abandoners', status: 'ACTIVE', objective: 'CONVERSIONS', dailyBudget: 50, spendToday: 38.92, roas: 6.12, impressions: 4560, clicks: 234, conversions: 12, trend: 'up' as const },
];

export default function CampaignsPage() {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Campaigns</h1>
          <p className="text-gray-500 mt-1">{DEMO_CAMPAIGNS.length} campaigns total, {DEMO_CAMPAIGNS.filter(c => c.status === 'ACTIVE').length} active</p>
        </div>
        <button className="px-4 py-2 bg-brand-600 text-white rounded-lg hover:bg-brand-700 transition-colors text-sm font-medium flex items-center gap-2">
          <Plus className="w-4 h-4" />
          New Campaign
        </button>
      </div>

      {/* Campaigns Table */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <table className="w-full">
          <thead>
            <tr className="border-b border-gray-100 bg-gray-50/50">
              <th className="text-left text-xs font-medium text-gray-500 uppercase tracking-wider px-6 py-3">Campaign</th>
              <th className="text-left text-xs font-medium text-gray-500 uppercase tracking-wider px-6 py-3">Status</th>
              <th className="text-right text-xs font-medium text-gray-500 uppercase tracking-wider px-6 py-3">Daily Budget</th>
              <th className="text-right text-xs font-medium text-gray-500 uppercase tracking-wider px-6 py-3">Spend Today</th>
              <th className="text-right text-xs font-medium text-gray-500 uppercase tracking-wider px-6 py-3">ROAS</th>
              <th className="text-right text-xs font-medium text-gray-500 uppercase tracking-wider px-6 py-3">Clicks</th>
              <th className="text-right text-xs font-medium text-gray-500 uppercase tracking-wider px-6 py-3">Conv.</th>
              <th className="text-center text-xs font-medium text-gray-500 uppercase tracking-wider px-6 py-3">Trend</th>
              <th className="w-10 px-6 py-3"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {DEMO_CAMPAIGNS.map((campaign) => (
              <tr key={campaign.id} className="hover:bg-gray-50/50 transition-colors">
                <td className="px-6 py-4">
                  <a href={`/campaigns/${campaign.id}`} className="font-medium text-gray-900 hover:text-brand-600 flex items-center gap-1">
                    {campaign.name}
                    <ArrowUpRight className="w-3.5 h-3.5 text-gray-400" />
                  </a>
                  <span className="text-xs text-gray-400">{campaign.objective}</span>
                </td>
                <td className="px-6 py-4">
                  <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${
                    campaign.status === 'ACTIVE' ? 'bg-green-50 text-green-700' : 'bg-gray-100 text-gray-600'
                  }`}>
                    {campaign.status === 'ACTIVE' ? (
                      <Play className="w-3 h-3" />
                    ) : (
                      <Pause className="w-3 h-3" />
                    )}
                    {campaign.status}
                  </span>
                </td>
                <td className="px-6 py-4 text-right font-medium text-gray-900">${campaign.dailyBudget}</td>
                <td className="px-6 py-4 text-right text-gray-600">${campaign.spendToday.toFixed(2)}</td>
                <td className="px-6 py-4 text-right">
                  <span className={`font-semibold ${campaign.roas >= 3 ? 'text-green-600' : campaign.roas >= 1 ? 'text-yellow-600' : 'text-red-600'}`}>
                    {campaign.roas > 0 ? `${campaign.roas.toFixed(2)}x` : '-'}
                  </span>
                </td>
                <td className="px-6 py-4 text-right text-gray-600">{campaign.clicks.toLocaleString()}</td>
                <td className="px-6 py-4 text-right font-medium text-gray-900">{campaign.conversions}</td>
                <td className="px-6 py-4 text-center">
                  {campaign.trend === 'up' ? (
                    <TrendingUp className="w-4 h-4 text-green-500 mx-auto" />
                  ) : campaign.trend === 'down' ? (
                    <TrendingDown className="w-4 h-4 text-red-500 mx-auto" />
                  ) : (
                    <span className="text-gray-300">-</span>
                  )}
                </td>
                <td className="px-6 py-4">
                  <button className="p-1 rounded hover:bg-gray-100">
                    <MoreHorizontal className="w-4 h-4 text-gray-400" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
