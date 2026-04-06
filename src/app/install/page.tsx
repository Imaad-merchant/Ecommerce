// Task 103: App listing page at /install with feature highlights
import { Zap, Brain, Shield, TrendingUp, RefreshCw, Target, BarChart3, Users, CheckCircle } from 'lucide-react';

const features = [
  { icon: Brain, title: 'AI Copy Generation', desc: '32 variants per product across 8 psychological angles. Per-audience copy that speaks differently to each demographic.' },
  { icon: TrendingUp, title: 'Thompson Sampling Optimizer', desc: 'Bayesian multi-armed bandit reallocates budget every 60 minutes. Winners get scaled, losers get killed — automatically.' },
  { icon: RefreshCw, title: 'Autonomous Fatigue Detection', desc: 'Detects creative fatigue before it kills your ROAS. Auto-generates fresh variants and resumes testing.' },
  { icon: Shield, title: 'Explainable Decisions', desc: 'Every agent action comes with a human-readable reason. "Paused V3 — ROAS 0.4x for 3 cycles, reallocated $84/day to V1."' },
  { icon: Target, title: 'Margin-Adjusted ROAS', desc: 'See true profit ROAS, not just revenue. We factor in COGS so you know which campaigns actually make money.' },
  { icon: Users, title: 'Audience Overlap Detection', desc: 'Warns when your ad sets compete against each other in Meta\'s auction. Stops wasted spend from internal bidding wars.' },
  { icon: BarChart3, title: 'LTV Attribution', desc: 'See which campaigns acquire your best customers — not just first purchase, but 90-day lifetime value.' },
  { icon: Zap, title: 'Approval Mode', desc: 'Full auto or suggest+approve. Enterprise merchants stay in control while still getting AI-powered optimization.' },
];

const pricing = [
  { name: 'Starter', price: '$299', period: '/mo', features: ['Up to $10K ad spend', '5 products', '160 AI variants/mo', 'Email support'], cta: 'Start Free Trial' },
  { name: 'Growth', price: '$799', period: '/mo', features: ['Up to $50K ad spend', '25 products', '800 AI variants/mo', 'Slack alerts', 'Priority support'], cta: 'Start Free Trial', popular: true },
  { name: 'Scale', price: '2%', period: 'of ad spend', features: ['Unlimited ad spend', 'Unlimited products', 'Unlimited variants', 'Dedicated CSM', 'Custom integrations'], cta: 'Contact Sales' },
];

export default function InstallPage() {
  return (
    <div className="min-h-screen bg-white">
      {/* Hero */}
      <div className="bg-gradient-to-br from-brand-900 via-brand-800 to-brand-700 text-white">
        <div className="max-w-6xl mx-auto px-6 py-20 text-center">
          <div className="inline-flex items-center gap-2 px-4 py-2 bg-white/10 rounded-full text-sm font-medium mb-6">
            <Zap className="w-4 h-4" /> Autonomous Ad Optimization Agent
          </div>
          <h1 className="text-5xl md:text-6xl font-bold mb-6">
            Your ads optimize themselves.<br />
            <span className="text-brand-300">24/7. No manual work.</span>
          </h1>
          <p className="text-xl text-brand-200 max-w-2xl mx-auto mb-10">
            ADLOOP connects to your Shopify store and Meta Ads account. It generates thousands of ad variations,
            tests them with Thompson Sampling, and shifts budget to winners — all autonomously.
          </p>
          <div className="flex gap-4 justify-center">
            <a href="/register" className="px-8 py-4 bg-white text-brand-700 rounded-xl font-semibold text-lg hover:bg-brand-50 transition-colors">
              Start 14-Day Free Trial
            </a>
            <a href="#features" className="px-8 py-4 border border-white/30 rounded-xl font-semibold text-lg hover:bg-white/10 transition-colors">
              See How It Works
            </a>
          </div>
          <p className="text-sm text-brand-300 mt-4">No credit card required. Works with any Shopify store.</p>
        </div>
      </div>

      {/* Features */}
      <div id="features" className="max-w-6xl mx-auto px-6 py-20">
        <div className="text-center mb-16">
          <h2 className="text-3xl font-bold text-gray-900 mb-4">Zero-Competitor Features</h2>
          <p className="text-lg text-gray-500">8 capabilities no other ad platform offers</p>
        </div>
        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-8">
          {features.map((f, i) => (
            <div key={i} className="p-6 rounded-2xl border border-gray-100 hover:shadow-lg hover:border-brand-200 transition-all">
              <div className="w-12 h-12 rounded-xl bg-brand-50 flex items-center justify-center mb-4">
                <f.icon className="w-6 h-6 text-brand-600" />
              </div>
              <h3 className="font-semibold text-gray-900 mb-2">{f.title}</h3>
              <p className="text-sm text-gray-500 leading-relaxed">{f.desc}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Pricing */}
      <div className="bg-gray-50 py-20">
        <div className="max-w-5xl mx-auto px-6">
          <div className="text-center mb-16">
            <h2 className="text-3xl font-bold text-gray-900 mb-4">Simple Pricing</h2>
            <p className="text-lg text-gray-500">Start free. Scale as you grow.</p>
          </div>
          <div className="grid md:grid-cols-3 gap-8">
            {pricing.map((plan, i) => (
              <div key={i} className={`bg-white rounded-2xl p-8 ${plan.popular ? 'ring-2 ring-brand-500 shadow-xl relative' : 'border border-gray-200'}`}>
                {plan.popular && (
                  <span className="absolute -top-3 left-1/2 -translate-x-1/2 px-4 py-1 bg-brand-500 text-white text-xs font-bold rounded-full">
                    MOST POPULAR
                  </span>
                )}
                <h3 className="text-lg font-semibold text-gray-900">{plan.name}</h3>
                <div className="mt-4 mb-6">
                  <span className="text-4xl font-bold text-gray-900">{plan.price}</span>
                  <span className="text-gray-500">{plan.period}</span>
                </div>
                <ul className="space-y-3 mb-8">
                  {plan.features.map((f, j) => (
                    <li key={j} className="flex items-center gap-2 text-sm text-gray-600">
                      <CheckCircle className="w-4 h-4 text-green-500 flex-shrink-0" />
                      {f}
                    </li>
                  ))}
                </ul>
                <button className={`w-full py-3 rounded-xl font-medium transition-colors ${
                  plan.popular ? 'bg-brand-600 text-white hover:bg-brand-700' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}>
                  {plan.cta}
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
