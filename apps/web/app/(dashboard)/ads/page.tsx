import { Sparkles, Filter, ArrowUpRight, Eye, MousePointer, ShoppingCart } from 'lucide-react';

const DEMO_VARIATIONS = [
  { id: '1', headline: 'Your Style, Elevated', primaryText: 'Why settle for ordinary? Our premium collection transforms your everyday look. Shop now and see why 10,000+ customers are obsessed.', product: 'Premium Wireless Earbuds', angle: 'aspiration', tone: 'luxury', score: 0.92, impressions: 14500, clicks: 580, conversions: 32, roas: 4.8, status: 'ACTIVE', imageUrl: null },
  { id: '2', headline: 'Hear Every Detail', primaryText: 'Crystal-clear sound meets all-day comfort. Active noise cancellation that actually works. Free shipping today only.', product: 'Premium Wireless Earbuds', angle: 'benefit', tone: 'direct', score: 0.87, impressions: 12300, clicks: 492, conversions: 28, roas: 4.2, status: 'ACTIVE', imageUrl: null },
  { id: '3', headline: '50% Off This Week', primaryText: 'Our best-selling earbuds at half the price. Over 5,000 five-star reviews can\'t be wrong. Grab yours before they\'re gone.', product: 'Premium Wireless Earbuds', angle: 'price', tone: 'direct', score: 0.84, impressions: 18900, clicks: 756, conversions: 35, roas: 3.1, status: 'ACTIVE', imageUrl: null },
  { id: '4', headline: 'Sound That Moves You', primaryText: 'From morning runs to late-night playlists, these earbuds keep up with your life. 24-hour battery. Water-resistant. Unbeatable.', product: 'Premium Wireless Earbuds', angle: 'lifestyle', tone: 'casual', score: 0.79, impressions: 8700, clicks: 261, conversions: 12, roas: 2.8, status: 'ACTIVE', imageUrl: null },
  { id: '5', headline: 'Stop Buying Cheap Audio', primaryText: 'How many pairs have you replaced this year? Invest in earbuds that last. Premium build. Premium sound. Period.', product: 'Premium Wireless Earbuds', angle: 'pain_point', tone: 'authoritative', score: 0.76, impressions: 6400, clicks: 192, conversions: 8, roas: 2.4, status: 'ACTIVE', imageUrl: null },
  { id: '6', headline: 'Just Dropped: New Colors', primaryText: 'The earbuds everyone is talking about now come in 6 stunning colors. Match your vibe. Free returns, always.', product: 'Premium Wireless Earbuds', angle: 'curiosity', tone: 'playful', score: 0.71, impressions: 3200, clicks: 96, conversions: 3, roas: 1.8, status: 'PENDING', imageUrl: null },
];

export default function AdsPage() {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Ad Variations</h1>
          <p className="text-gray-500 mt-1">{DEMO_VARIATIONS.length} variations across all products</p>
        </div>
        <div className="flex gap-3">
          <button className="px-4 py-2 border border-gray-200 rounded-lg hover:bg-gray-50 text-sm font-medium flex items-center gap-2">
            <Filter className="w-4 h-4" /> Filter
          </button>
          <button className="px-4 py-2 bg-brand-600 text-white rounded-lg hover:bg-brand-700 transition-colors text-sm font-medium flex items-center gap-2">
            <Sparkles className="w-4 h-4" /> Generate New
          </button>
        </div>
      </div>

      {/* Ad Variation Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {DEMO_VARIATIONS.map((variation) => (
          <div key={variation.id} className="bg-white rounded-xl border border-gray-200 overflow-hidden hover:shadow-lg transition-shadow group">
            {/* Mock Ad Preview */}
            <div className="bg-gradient-to-br from-gray-100 to-gray-200 h-48 flex items-center justify-center relative">
              <div className="text-center px-6">
                <p className="text-lg font-bold text-gray-700">{variation.headline}</p>
                <p className="text-xs text-gray-500 mt-2">{variation.product}</p>
              </div>
              {/* Score Badge */}
              <div className={`absolute top-3 right-3 px-2 py-1 rounded-full text-xs font-bold ${
                variation.score >= 0.85 ? 'bg-green-500 text-white' :
                variation.score >= 0.7 ? 'bg-yellow-500 text-white' :
                'bg-gray-400 text-white'
              }`}>
                {(variation.score * 100).toFixed(0)}
              </div>
              {/* Status Badge */}
              <div className={`absolute top-3 left-3 px-2 py-1 rounded-full text-xs font-medium ${
                variation.status === 'ACTIVE' ? 'bg-green-50 text-green-700' : 'bg-gray-100 text-gray-600'
              }`}>
                {variation.status}
              </div>
            </div>

            <div className="p-4">
              {/* Copy */}
              <p className="text-sm text-gray-700 line-clamp-2">{variation.primaryText}</p>

              {/* Tags */}
              <div className="flex gap-2 mt-3">
                <span className="px-2 py-0.5 bg-purple-50 text-purple-700 rounded-full text-xs font-medium">{variation.angle}</span>
                <span className="px-2 py-0.5 bg-blue-50 text-blue-700 rounded-full text-xs font-medium">{variation.tone}</span>
              </div>

              {/* Metrics */}
              <div className="grid grid-cols-3 gap-3 mt-4 pt-4 border-t border-gray-100">
                <div className="text-center">
                  <div className="flex items-center justify-center gap-1 text-gray-400 mb-1">
                    <Eye className="w-3 h-3" />
                    <span className="text-xs">Impr.</span>
                  </div>
                  <p className="text-sm font-semibold text-gray-900">{(variation.impressions / 1000).toFixed(1)}k</p>
                </div>
                <div className="text-center">
                  <div className="flex items-center justify-center gap-1 text-gray-400 mb-1">
                    <MousePointer className="w-3 h-3" />
                    <span className="text-xs">Clicks</span>
                  </div>
                  <p className="text-sm font-semibold text-gray-900">{variation.clicks}</p>
                </div>
                <div className="text-center">
                  <div className="flex items-center justify-center gap-1 text-gray-400 mb-1">
                    <ShoppingCart className="w-3 h-3" />
                    <span className="text-xs">ROAS</span>
                  </div>
                  <p className={`text-sm font-bold ${variation.roas >= 3 ? 'text-green-600' : variation.roas >= 1 ? 'text-yellow-600' : 'text-red-600'}`}>
                    {variation.roas.toFixed(1)}x
                  </p>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
