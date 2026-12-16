import React, { useState } from 'react';
import axios from 'axios';
import { CreditCard, ShieldCheck, Zap, AlertCircle, ExternalLink, Wallet } from 'lucide-react';
import { formatNaira, type ProPrice } from '../lib/pricing';

interface PaymentModalProps {
  email: string;
  uid: string;
  plan: 'Free' | 'Pro';
  price: ProPrice;
  onClose: () => void;
}

export default function PaymentModal({  email,
  uid,
  plan,
  price,
  onClose, }: PaymentModalProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handlePayment = async () => {
    setLoading(true);
    setError('');
    try {
      const response = await axios.post('/api/payments/initialize', { email, uid });
      
      const redirectUrl = response.data.payment_url;
      
      if (redirectUrl) {
        window.location.href = redirectUrl;
      } else {
        throw new Error('Failed to get payment URL from Paystack');
      }
    } catch (err: any) {
      setError(err.response?.data?.error || err.message || 'Payment initialization failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-slate-100 overflow-hidden">
        <div className="p-8">
          <div className="flex justify-between items-start mb-6">
            <div className="w-12 h-12 bg-brand-50 rounded-2xl flex items-center justify-center text-brand-600">
              <Wallet size={24} />
            </div>
            <button onClick={onClose} className="text-slate-400 hover:text-slate-600 transition-colors">
              <AlertCircle size={24} className="rotate-45" />
            </button>
          </div>

          <h2 className="text-2xl font-bold text-slate-900 mb-2">Upgrade to {plan}</h2>
          <p className="text-slate-500 mb-8">
            {price.durationDays} days of Pro for ${price.usd}, paid securely in Naira with Paystack
          </p>

          <div className="bg-slate-50 p-6 rounded-2xl border border-slate-100 mb-8">
            <div className="flex justify-between items-center mb-4">
              <span className="text-slate-600 font-medium">{plan} Plan · {price.durationDays} days</span>
              <div className="text-right">
                <div className="text-2xl font-bold text-slate-900">${price.usd}</div>
                {price.ngn > 0 && (
                  <div className="text-sm text-slate-500">≈ {formatNaira(price.ngn)}</div>
                )}
              </div>
            </div>
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-sm text-slate-600">
                <Zap size={16} className="text-brand-500" />
                Unlimited Proposals
              </div>
              <div className="flex items-center gap-2 text-sm text-slate-600">
                <ShieldCheck size={16} className="text-brand-500" />
                Secure Online Payment
              </div>
            </div>
          </div>

          {error && (
            <div className="flex items-center gap-2 p-3 bg-red-50 text-red-600 rounded-lg text-sm mb-6">
              <AlertCircle size={16} />
              {error}
            </div>
          )}

          <button
            onClick={handlePayment}
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 px-4 py-4 bg-slate-900 text-white rounded-xl font-bold hover:bg-slate-800 transition-all disabled:opacity-50 shadow-lg shadow-slate-900/20"
          >
            {loading ? 'Initializing...' : 'Pay with Paystack'}
            {!loading && <ExternalLink size={18} />}
          </button>
          
          <p className="text-center text-xs text-slate-400 mt-6">
            Secure payments powered by <span className="font-bold text-[#F7A600]">Paystack</span>
          </p>
        </div>
      </div>
    </div>
  );
}
