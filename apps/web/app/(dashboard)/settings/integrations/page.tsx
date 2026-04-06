import { CheckCircle, XCircle, ExternalLink, RefreshCw } from 'lucide-react';

export default function IntegrationsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Integrations</h1>
        <p className="text-gray-500 mt-1">Connect your Shopify store and Meta Ads account</p>
      </div>

      <div className="grid gap-6">
        {/* Shopify */}
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-green-50 flex items-center justify-center">
                <svg className="w-7 h-7" viewBox="0 0 24 24" fill="#96bf48">
                  <path d="M15.337 23.979l7.216-1.561s-2.604-17.613-2.625-17.73a.375.375 0 0 0-.338-.311c-.142-.012-2.97-.042-2.97-.042s-1.965-1.906-2.193-2.129a.478.478 0 0 0-.268-.12l-1.498 23.893z" />
                  <path d="M13.728 8.039l-1.04 3.098s-1.143-.522-2.477-.522c-2.002 0-2.103 1.258-2.103 1.574 0 1.73 4.505 2.392 4.505 6.439 0 3.186-2.02 5.238-4.748 5.238-3.27 0-4.942-2.035-4.942-2.035l.876-2.893s1.716 1.476 3.168 1.476c.949 0 1.336-.748 1.336-1.296 0-2.261-3.695-2.362-3.695-6.063 0-3.117 2.24-6.136 6.76-6.136 1.74 0 2.36.502 2.36.502z" />
                </svg>
              </div>
              <div>
                <h3 className="text-lg font-semibold text-gray-900">Shopify</h3>
                <p className="text-sm text-gray-500">Sync products, orders, and revenue data</p>
              </div>
            </div>
            <div className="flex items-center gap-2 text-green-600">
              <CheckCircle className="w-5 h-5" />
              <span className="text-sm font-medium">Connected</span>
            </div>
          </div>
          <div className="mt-4 p-4 bg-gray-50 rounded-lg">
            <div className="grid grid-cols-3 gap-4 text-sm">
              <div>
                <p className="text-gray-400">Store</p>
                <p className="font-medium text-gray-900">my-store.myshopify.com</p>
              </div>
              <div>
                <p className="text-gray-400">Products Synced</p>
                <p className="font-medium text-gray-900">127</p>
              </div>
              <div>
                <p className="text-gray-400">Last Sync</p>
                <p className="font-medium text-gray-900">8 minutes ago</p>
              </div>
            </div>
          </div>
          <div className="mt-4 flex gap-3">
            <button className="px-4 py-2 border border-gray-200 rounded-lg hover:bg-gray-50 text-sm font-medium flex items-center gap-2">
              <RefreshCw className="w-4 h-4" /> Sync Now
            </button>
            <button className="px-4 py-2 text-red-600 hover:bg-red-50 rounded-lg text-sm font-medium">
              Disconnect
            </button>
          </div>
        </div>

        {/* Meta Ads */}
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-blue-50 flex items-center justify-center">
                <svg className="w-7 h-7" viewBox="0 0 24 24" fill="#1877f2">
                  <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
                </svg>
              </div>
              <div>
                <h3 className="text-lg font-semibold text-gray-900">Meta Ads</h3>
                <p className="text-sm text-gray-500">Manage campaigns on Facebook and Instagram</p>
              </div>
            </div>
            <div className="flex items-center gap-2 text-green-600">
              <CheckCircle className="w-5 h-5" />
              <span className="text-sm font-medium">Connected</span>
            </div>
          </div>
          <div className="mt-4 p-4 bg-gray-50 rounded-lg">
            <div className="grid grid-cols-3 gap-4 text-sm">
              <div>
                <p className="text-gray-400">Ad Account</p>
                <p className="font-medium text-gray-900">act_123456789</p>
              </div>
              <div>
                <p className="text-gray-400">Active Campaigns</p>
                <p className="font-medium text-gray-900">4</p>
              </div>
              <div>
                <p className="text-gray-400">Token Expires</p>
                <p className="font-medium text-gray-900">In 45 days</p>
              </div>
            </div>
          </div>
          <div className="mt-4 flex gap-3">
            <button className="px-4 py-2 border border-gray-200 rounded-lg hover:bg-gray-50 text-sm font-medium flex items-center gap-2">
              <RefreshCw className="w-4 h-4" /> Refresh Token
            </button>
            <button className="px-4 py-2 text-red-600 hover:bg-red-50 rounded-lg text-sm font-medium">
              Disconnect
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
