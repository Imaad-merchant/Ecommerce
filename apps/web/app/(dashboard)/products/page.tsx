import { RefreshCw, ExternalLink, ImagePlus } from 'lucide-react';

const DEMO_PRODUCTS = [
  { id: '1', title: 'Premium Wireless Earbuds', price: 79.99, compareAtPrice: 129.99, status: 'active', imageUrl: null, variations: 12, activeAds: 8, roas: 4.2, inventory: 342 },
  { id: '2', title: 'Classic Leather Wallet', price: 49.99, compareAtPrice: null, status: 'active', imageUrl: null, variations: 8, activeAds: 5, roas: 3.1, inventory: 567 },
  { id: '3', title: 'Organic Cotton Hoodie', price: 65.00, compareAtPrice: 85.00, status: 'active', imageUrl: null, variations: 10, activeAds: 6, roas: 2.8, inventory: 189 },
  { id: '4', title: 'Stainless Steel Water Bottle', price: 34.99, compareAtPrice: null, status: 'active', imageUrl: null, variations: 6, activeAds: 4, roas: 5.1, inventory: 823 },
  { id: '5', title: 'Minimalist Desk Lamp', price: 89.99, compareAtPrice: 119.99, status: 'active', imageUrl: null, variations: 4, activeAds: 2, roas: 1.9, inventory: 156 },
  { id: '6', title: 'Bamboo Sunglasses', price: 42.00, compareAtPrice: null, status: 'draft', imageUrl: null, variations: 0, activeAds: 0, roas: 0, inventory: 432 },
];

export default function ProductsPage() {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Products</h1>
          <p className="text-gray-500 mt-1">Synced from Shopify. Last sync: 8 min ago</p>
        </div>
        <button className="px-4 py-2 border border-gray-200 rounded-lg hover:bg-gray-50 text-sm font-medium flex items-center gap-2">
          <RefreshCw className="w-4 h-4" /> Sync Now
        </button>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <table className="w-full">
          <thead>
            <tr className="border-b border-gray-100 bg-gray-50/50">
              <th className="text-left text-xs font-medium text-gray-500 uppercase tracking-wider px-6 py-3">Product</th>
              <th className="text-right text-xs font-medium text-gray-500 uppercase tracking-wider px-6 py-3">Price</th>
              <th className="text-right text-xs font-medium text-gray-500 uppercase tracking-wider px-6 py-3">Inventory</th>
              <th className="text-right text-xs font-medium text-gray-500 uppercase tracking-wider px-6 py-3">Variations</th>
              <th className="text-right text-xs font-medium text-gray-500 uppercase tracking-wider px-6 py-3">Active Ads</th>
              <th className="text-right text-xs font-medium text-gray-500 uppercase tracking-wider px-6 py-3">ROAS</th>
              <th className="text-center text-xs font-medium text-gray-500 uppercase tracking-wider px-6 py-3">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {DEMO_PRODUCTS.map((product) => (
              <tr key={product.id} className="hover:bg-gray-50/50 transition-colors">
                <td className="px-6 py-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-gray-100 flex items-center justify-center text-gray-400">
                      <ImagePlus className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="font-medium text-gray-900">{product.title}</p>
                      <span className={`text-xs ${product.status === 'active' ? 'text-green-600' : 'text-gray-400'}`}>
                        {product.status}
                      </span>
                    </div>
                  </div>
                </td>
                <td className="px-6 py-4 text-right">
                  <span className="font-medium text-gray-900">${product.price}</span>
                  {product.compareAtPrice && (
                    <span className="text-xs text-gray-400 line-through ml-1">${product.compareAtPrice}</span>
                  )}
                </td>
                <td className="px-6 py-4 text-right text-gray-600">{product.inventory}</td>
                <td className="px-6 py-4 text-right text-gray-600">{product.variations}</td>
                <td className="px-6 py-4 text-right font-medium text-gray-900">{product.activeAds}</td>
                <td className="px-6 py-4 text-right">
                  {product.roas > 0 ? (
                    <span className={`font-semibold ${product.roas >= 3 ? 'text-green-600' : product.roas >= 1 ? 'text-yellow-600' : 'text-red-600'}`}>
                      {product.roas.toFixed(1)}x
                    </span>
                  ) : (
                    <span className="text-gray-300">-</span>
                  )}
                </td>
                <td className="px-6 py-4 text-center">
                  <button className="px-3 py-1.5 bg-brand-50 text-brand-700 rounded-lg hover:bg-brand-100 text-xs font-medium">
                    Generate Ads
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
