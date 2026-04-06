import { ArrowLeft, Play, Pause, Edit, BarChart3, DollarSign, Target, Users } from 'lucide-react';
import { KpiCard } from '@/components/dashboard/kpi-card';
import { SpendRevenueChart } from '@/components/charts/spend-revenue-chart';

export default function CampaignDetailPage({ params }: { params: { id: string } }) {
  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-4">
        <a href="/campaigns" className="p-2 rounded-lg hover:bg-gray-100 transition-colors">
          <ArrowLeft className="w-5 h-5 text-gray-500" />
        </a>
        <div className="flex-1">
          <h1 className="text-2xl font-bold text-gray-900">Summer Collection 2024</h1>
          <div className="flex items-center gap-3 mt-1">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-green-50 text-green-700">
              <Play className="w-3 h-3" /> ACTIVE
            </span>
            <span className="text-sm text-gray-400">Objective: CONVERSIONS</span>
            <span className="text-sm text-gray-400">Created Mar 15, 2024</span>
          </div>
        </div>
        <div className="flex gap-2">
          <button className="px-4 py-2 border border-gray-200 rounded-lg hover:bg-gray-50 text-sm font-medium flex items-center gap-2">
            <Pause className="w-4 h-4" /> Pause
          </button>
          <button className="px-4 py-2 border border-gray-200 rounded-lg hover:bg-gray-50 text-sm font-medium flex items-center gap-2">
            <Edit className="w-4 h-4" /> Edit
          </button>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-4 gap-4">
        <KpiCard title="Daily Budget" value="$150.00" icon={DollarSign} iconColor="text-blue-600 bg-blue-50" />
        <KpiCard title="ROAS (7d)" value="4.21x" change={12.3} icon={Target} iconColor="text-green-600 bg-green-50" trend="up" />
        <KpiCard title="Conversions (7d)" value="127" change={8.5} icon={BarChart3} iconColor="text-purple-600 bg-purple-50" trend="up" />
        <KpiCard title="Active Ad Sets" value="4" icon={Users} iconColor="text-orange-600 bg-orange-50" />
      </div>

      {/* Chart */}
      <SpendRevenueChart />

      {/* Ad Sets */}
      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">Ad Sets</h3>
        <div className="space-y-3">
          {[
            { name: 'Broad Audience 18-35', budget: 50, spend: 42.18, roas: 4.8, ads: 8, status: 'ACTIVE' },
            { name: 'Interest: Fashion', budget: 40, spend: 31.25, roas: 3.9, ads: 6, status: 'ACTIVE' },
            { name: 'Lookalike - Purchasers', budget: 35, spend: 28.50, roas: 5.2, ads: 5, status: 'ACTIVE' },
            { name: 'Retargeting - Viewers', budget: 25, spend: 18.92, roas: 6.1, ads: 4, status: 'ACTIVE' },
          ].map((adSet, i) => (
            <div key={i} className="flex items-center justify-between p-4 rounded-lg border border-gray-100 hover:bg-gray-50 transition-colors">
              <div>
                <p className="font-medium text-gray-900">{adSet.name}</p>
                <p className="text-sm text-gray-500">{adSet.ads} active ads</p>
              </div>
              <div className="flex items-center gap-8 text-sm">
                <div className="text-right">
                  <p className="text-gray-400">Budget</p>
                  <p className="font-medium">${adSet.budget}/day</p>
                </div>
                <div className="text-right">
                  <p className="text-gray-400">Spend</p>
                  <p className="font-medium">${adSet.spend}</p>
                </div>
                <div className="text-right">
                  <p className="text-gray-400">ROAS</p>
                  <p className="font-semibold text-green-600">{adSet.roas}x</p>
                </div>
                <span className="px-2.5 py-1 rounded-full text-xs font-medium bg-green-50 text-green-700">
                  {adSet.status}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
