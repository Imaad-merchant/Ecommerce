import { Shield, AlertTriangle, Save } from 'lucide-react';

export default function GuardrailsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Safety Guardrails</h1>
        <p className="text-gray-500 mt-1">Set hard limits to keep the AI agent within safe boundaries</p>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <div className="flex items-center gap-2 mb-6">
          <Shield className="w-5 h-5 text-brand-600" />
          <h3 className="text-lg font-semibold text-gray-900">Budget Guardrails</h3>
        </div>

        <div className="grid grid-cols-2 gap-6">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Max Daily Spend</label>
            <div className="relative">
              <span className="absolute left-3 top-2.5 text-gray-400">$</span>
              <input type="number" defaultValue={1000} className="w-full pl-7 pr-4 py-2.5 border border-gray-200 rounded-lg focus:ring-2 focus:ring-brand-500 focus:border-transparent" />
            </div>
            <p className="text-xs text-gray-400 mt-1">Agent will never exceed this total daily spend</p>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Max Budget Shift per Cycle</label>
            <div className="relative">
              <input type="number" defaultValue={25} className="w-full pr-8 pl-4 py-2.5 border border-gray-200 rounded-lg focus:ring-2 focus:ring-brand-500 focus:border-transparent" />
              <span className="absolute right-3 top-2.5 text-gray-400">%</span>
            </div>
            <p className="text-xs text-gray-400 mt-1">Max % any ad set's budget can change per optimization</p>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Min Budget per Ad Set</label>
            <div className="relative">
              <span className="absolute left-3 top-2.5 text-gray-400">$</span>
              <input type="number" defaultValue={5} className="w-full pl-7 pr-4 py-2.5 border border-gray-200 rounded-lg focus:ring-2 focus:ring-brand-500 focus:border-transparent" />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Max Budget per Ad Set</label>
            <div className="relative">
              <span className="absolute left-3 top-2.5 text-gray-400">$</span>
              <input type="number" defaultValue={500} className="w-full pl-7 pr-4 py-2.5 border border-gray-200 rounded-lg focus:ring-2 focus:ring-brand-500 focus:border-transparent" />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Min Active Ads</label>
            <input type="number" defaultValue={3} className="w-full px-4 py-2.5 border border-gray-200 rounded-lg focus:ring-2 focus:ring-brand-500 focus:border-transparent" />
            <p className="text-xs text-gray-400 mt-1">Agent will always maintain at least this many active ads</p>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Max Active Ads</label>
            <input type="number" defaultValue={50} className="w-full px-4 py-2.5 border border-gray-200 rounded-lg focus:ring-2 focus:ring-brand-500 focus:border-transparent" />
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <div className="flex items-center gap-2 mb-6">
          <AlertTriangle className="w-5 h-5 text-orange-600" />
          <h3 className="text-lg font-semibold text-gray-900">Anomaly Detection</h3>
        </div>

        <div className="grid grid-cols-2 gap-6">
          <div>
            <label className="flex items-center gap-3 mb-4">
              <input type="checkbox" defaultChecked className="w-4 h-4 rounded border-gray-300 text-brand-600 focus:ring-brand-500" />
              <span className="text-sm font-medium text-gray-700">Auto-pause on spend anomaly</span>
            </label>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Spend Spike Threshold</label>
              <div className="relative">
                <input type="number" defaultValue={2.0} step={0.1} className="w-full pr-8 pl-4 py-2.5 border border-gray-200 rounded-lg focus:ring-2 focus:ring-brand-500 focus:border-transparent" />
                <span className="absolute right-3 top-2.5 text-gray-400">x</span>
              </div>
              <p className="text-xs text-gray-400 mt-1">Pause if spend rate exceeds this multiplier of the 7-day average</p>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Min Impressions Before Optimizing</label>
            <input type="number" defaultValue={100} className="w-full px-4 py-2.5 border border-gray-200 rounded-lg focus:ring-2 focus:ring-brand-500 focus:border-transparent" />
            <p className="text-xs text-gray-400 mt-1">Ads need this many impressions before the optimizer touches them</p>

            <div className="mt-4">
              <label className="block text-sm font-medium text-gray-700 mb-2">Require Human Approval Above</label>
              <div className="relative">
                <span className="absolute left-3 top-2.5 text-gray-400">$</span>
                <input type="number" defaultValue={200} className="w-full pl-7 pr-4 py-2.5 border border-gray-200 rounded-lg focus:ring-2 focus:ring-brand-500 focus:border-transparent" />
              </div>
              <p className="text-xs text-gray-400 mt-1">Budget changes above this amount need your approval</p>
            </div>
          </div>
        </div>
      </div>

      <div className="flex justify-end">
        <button className="px-6 py-2.5 bg-brand-600 text-white rounded-lg hover:bg-brand-700 transition-colors font-medium flex items-center gap-2">
          <Save className="w-4 h-4" /> Save Guardrails
        </button>
      </div>
    </div>
  );
}
