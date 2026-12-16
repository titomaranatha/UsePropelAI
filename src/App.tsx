import React, { useState, useEffect, Suspense, lazy } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Sparkles, Zap, Shield, Clock, ArrowRight, CheckCircle2, Check, X, LogOut, User as UserIcon } from 'lucide-react';
import { generateProposal } from './services/gemini';
import { ProposalData } from './types';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import { doc, onSnapshot, setDoc, updateDoc } from 'firebase/firestore';
import { cn, isProProfile, isTrialExpired, getRemainingTrialDays } from './lib/utils';
import axios from "axios";
import { useProPrice, formatNaira } from './lib/pricing';

const ProposalForm = lazy(() => import('./components/ProposalForm'));
const ProposalPreview = lazy(() => import('./components/ProposalPreview'));
const Auth = lazy(() => import('./components/Auth'));
const PaymentModal = lazy(() => import('./components/PaymentModal'));
const Profile = lazy(() => import('./components/Profile'));

const LoadingPanel = ({ label = 'Loading...' }: { label?: string }) => (
  <div className="flex min-h-55 items-center justify-center rounded-2xl border border-slate-200 bg-white/80 text-sm font-medium text-slate-500">
    {label}
  </div>
);

type UserProfileState = {
  role: string;
  displayName?: string;
  logoUrl?: string;
  brandColor?: string;
  isTrialExpired?: boolean;
  trialEndsAt?: string;
  proExpiresAt?: string;
  [key: string]: any;
};

export default function App() {
  const [view, setView] = useState<'landing' | 'form' | 'preview' | 'auth' | 'profile'>('landing');
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatedContent, setGeneratedContent] = useState('');
  const [currentLogo, setCurrentLogo] = useState<string | undefined>();
  const [user, setUser] = useState<User | null>(null);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState<{ name: 'Free' | 'Pro' } | null>(null);
  const proPrice = useProPrice();

  const [betaProfile, setBetaProfile] = useState<{ displayName?: string, logoUrl?: string, brandColor?: string }>(() => {
  	try {
  		const stored = localStorage.getItem('beta_tester_profile');
  		return stored ? JSON.parse(stored) : { displayName: 'Beta Tester', brandColor: '#4F46E5', logoUrl: '' };
  	} catch {
  		return { displayName: 'Beta Tester', brandColor: '#4F46E5', logoUrl: '' };
  	}
  });

  const [userProfile, setUserProfile] = useState<UserProfileState | null>(null);

  useEffect(() => {
    if (window.location.search.includes('beta=true')) {
      localStorage.setItem('beta_tester_session', 'true');
      const url = new URL(window.location.href);
      url.searchParams.delete('beta');
      window.history.replaceState({}, document.title, url.pathname + url.search);
    }
  }, []);

  useEffect(() => {
  const verifyPayment = async () => {
    if (!user || user.uid === 'beta_tester') return;

    const params = new URLSearchParams(window.location.search);

    const paymentStatus = params.get('payment');
    const reference = params.get('reference');

    if (
      paymentStatus === 'success' &&
      reference
    ) {
      try {
        const response = await axios.get(
          `/api/payments/verify/${reference}`
        );

        if (response.data.pro) {
          alert('Payment successful! Your Pro plan is now active.');
        }
        // Remove ?payment=...&reference=... so a page refresh doesn't verify again.
        window.history.replaceState({}, document.title, window.location.pathname);
      } catch (error) {
        console.error('Verification failed', error);
      }
    }
  };

  verifyPayment();
}, [user]);
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (userSnap) => {
      if (userSnap) {
        setUser(userSnap);
        localStorage.removeItem('beta_tester_session');
      } else {
        const isBeta = localStorage.getItem('beta_tester_session') === 'true';
        if (isBeta) {
          setUser({
            uid: 'beta_tester',
            email: 'beta@tester.com',
            displayName: 'Beta Tester'
          } as any);
        } else {
          setUser(null);
        }
      }
      setIsAuthReady(true);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!user) {
      setUserProfile(null);
      return;
    }

    if (user.uid === 'beta_tester') {
      setUserProfile({ 
        role: 'pro', 
        displayName: betaProfile.displayName || 'Beta Tester', 
        brandColor: betaProfile.brandColor || '#4F46E5', 
        logoUrl: betaProfile.logoUrl || '' 
      });
      return;
    }

    const userDocRef = doc(db, 'users', user.uid);
    const unsubscribe = onSnapshot(userDocRef, async (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data() as any;
        const expired = isTrialExpired(data);
        setUserProfile({ ...data, isTrialExpired: expired });
      } else {
        // Create default profile if it doesn't exist — grant pro trial
        const trialEndsAt = new Date(Date.now() + 15 * 24 * 60 * 60 * 1000).toISOString();
        const defaultProfile = {
          uid: user.uid,
          email: user.email,
          role: 'pro',
          trialEndsAt: trialEndsAt,
          createdAt: new Date().toISOString()
        };
        try {
          // Ensure write is awaited and errors are surfaced
          await setDoc(userDocRef, defaultProfile);
          setUserProfile({ ...defaultProfile, isTrialExpired: false });
        } catch (error) {
          try {
            handleFirestoreError(error, OperationType.CREATE, `users/${user.uid}`);
          } catch (err) {
            // handleFirestoreError throws after logging; make sure we still report
            console.error('Failed to create user profile:', err);
          }
        }
      }
    }, (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, `users/${user.uid}`);
      } catch (err) {
        console.error('Snapshot read error:', err);
      }
    });
    return () => unsubscribe();
  }, [user, betaProfile]);

  const handleStart = () => {
    if (!user) {
      setView('auth');
    } else {
      setView('form');
    }
  };

  const handleGenerate = async (data: ProposalData & { logoBase64?: string }) => {
    setIsGenerating(true);
    try {
      // Block generation for users whose trial has expired
      if (userProfile?.isTrialExpired) {
        setSelectedPlan({ name: 'Pro' });
        setShowPaymentModal(true);
        return;
      }
      const branding = {
        logoUrl: userProfile?.logoUrl,
        brandColor: userProfile?.brandColor,
        logoBase64: data.logoBase64
      };
      const content = await generateProposal(data, userProfile?.displayName, branding);
      setCurrentLogo(data.logoBase64);

      // Save to Firestore if user is logged in and not a beta tester
      if (user && user.uid !== 'beta_tester') {
        const proposalId = `prop_${Date.now()}`;
        await setDoc(doc(db, 'proposals', proposalId), {
          userId: user.uid,
          clientName: data.clientName,
          clientCompany: data.clientCompany,
          projectType: data.projectType,
          content: content,
          createdAt: new Date().toISOString()
        });
      }

      setGeneratedContent(content);
      setView('preview');
    } catch (error) {
      console.error('Generation failed:', error);
      alert('Failed to generate proposal. Please try again.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleLogout = async () => {
    localStorage.removeItem('beta_tester_session');
    await signOut(auth);
    setUser(null);
    setView('landing');
  };

  const handleBetaLogin = () => {
    localStorage.setItem('beta_tester_session', 'true');
    setUser({
      uid: 'beta_tester',
      email: 'beta@tester.com',
      displayName: 'Beta Tester'
    } as any);
    setView('form');
  };

  const openPayment = (plan: 'Free' | 'Pro') => {
    if (!user) {
      setView('auth');
      return;
    }
    setSelectedPlan({ name: plan });
    setShowPaymentModal(true);
  };

  if (!isAuthReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="w-12 h-12 border-4 border-brand-200 border-t-brand-600 rounded-full animate-spin"></div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 selection:bg-brand-100 selection:text-brand-900">
      {/* Navigation */}
      <nav className="fixed top-0 left-0 right-0 z-50 bg-white/80 backdrop-blur-md border-b border-slate-100">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div 
            className="flex items-center gap-2 cursor-pointer" 
            onClick={() => setView('landing')}
          >
            <div className="w-8 h-8 bg-slate-900 rounded-lg flex items-center justify-center text-white font-bold">P</div>
            <span className="text-xl font-bold tracking-tight text-slate-900">PropelAI</span>
          </div>
          <div className="flex items-center gap-6">
            <button 
              onClick={() => {
                setView('landing');
                setTimeout(() => {
                  document.getElementById('pricing')?.scrollIntoView({ behavior: 'smooth' });
                }, 100);
              }}
              className="hidden sm:block text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors"
            >
              Pricing
            </button>
            
            {user ? (
              <div className="flex items-center gap-4">
                <button
                  onClick={() => setView('profile')}
                  className={cn(
                    "text-sm font-semibold transition-all flex items-center gap-1.5 px-3.5 py-2 rounded-xl cursor-pointer",
                    view === 'profile'
                      ? "bg-slate-900 text-white"
                      : "bg-slate-100 hover:bg-slate-200 text-slate-700"
                  )}
                  title="View Saved Proposals & Workspace"
                >
                  <Clock size={15} />
                  <span>Dashboard</span>
                  {userProfile && (
                    <div className="flex items-center gap-2">
                      <span className={cn(
                        "ml-1 px-1.5 py-0.5 rounded text-[9px] font-extrabold uppercase tracking-widest",
                        isProProfile(userProfile) 
                          ? "bg-brand-650 text-white" 
                          : "bg-slate-300 text-slate-700"
                      )}>
                        {userProfile.isTrialExpired ? 'Expired' : (userProfile.role || 'Free')}
                      </span>
                      {(userProfile.trialEndsAt || userProfile.proExpiresAt) && (
                        (() => {
                          const rem = getRemainingTrialDays(userProfile as any);
                          return (
                            <span className={cn('text-[11px] font-semibold', rem.color)}>
                              {rem.text}
                            </span>
                          );
                        })()
                      )}
                    </div>
                  )}
                </button>
                <button 
                  onClick={handleLogout}
                  className="p-2.5 bg-slate-50 hover:bg-slate-100 border border-slate-100 text-slate-600 hover:text-slate-900 transition-colors rounded-xl"
                  title="Sign Out"
                >
                  <LogOut size={18} />
                </button>
                <button 
                  onClick={handleStart}
                  className="bg-brand-600 text-white px-4 py-2.5 rounded-xl text-sm font-bold hover:bg-brand-700 transition-all shadow-md shadow-brand-600/10"
                >
                  New Proposal
                </button>
              </div>
            ) : (
              <button 
                onClick={() => setView('auth')}
                className="bg-slate-900 text-white px-4 py-2 rounded-lg text-sm font-bold hover:bg-slate-800 transition-all"
              >
                Sign In
              </button>
            )}
          </div>
        </div>
      </nav>

      <main className="pt-32 pb-20 px-4">
        <AnimatePresence mode="wait">
          {view === 'landing' && (
            <motion.div
              key="landing"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="max-w-5xl mx-auto"
            >
              <div className="relative overflow-hidden rounded-4xl border border-slate-200/80 bg-linear-to-br from-white via-slate-50 to-brand-50/60 p-8 shadow-[0_25px_80px_-35px_rgba(15,23,42,0.45)] sm:p-12">
                <div className="absolute inset-0"
                  style={{
                    backgroundImage:
                      'radial-gradient(circle at top left, rgba(37, 99, 235, 0.16), transparent 35%), radial-gradient(circle at bottom right, rgba(14, 165, 233, 0.16), transparent 32%)',
                  }}
                />
                <div className="relative text-center mb-16">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-brand-50 border border-brand-100 text-brand-700 text-xs font-bold uppercase tracking-wider mb-6">
                    <Sparkles size={14} />
                    AI-Powered Proposal Generator
                  </div>
                  <h1 className="text-5xl sm:text-7xl font-bold text-slate-900 tracking-tight mb-6 leading-[1.1]">
                    Close Clients Faster with <br />
                    <span className="text-brand-600">Polished Proposals</span>
                  </h1>
                  <p className="text-xl text-slate-600 max-w-2xl mx-auto mb-10 leading-relaxed">
                    Generate professional proposals, pricing breakdowns, and contracts in minutes — not hours. Stop wasting time on formatting and start winning more work.
                  </p>
                  
                  <div className="flex flex-col sm:flex-row items-center justify-center gap-4 mb-12">
                    <button
                      onClick={handleStart}
                      className="w-full sm:w-auto px-8 py-4 bg-slate-900 text-white rounded-2xl font-bold text-lg shadow-xl shadow-slate-900/25 hover:bg-slate-800 hover:-translate-y-1 transition-all flex items-center justify-center gap-2"
                    >
                      {user ? 'Create Proposal' : 'Start Free (3 Proposals)'}
                      <ArrowRight size={20} />
                    </button>
                    <div className="flex items-center gap-2 text-slate-500 text-sm">
                      <CheckCircle2 size={16} className="text-brand-500" />
                      Demo-ready experience with zero setup for preview
                    </div>
                  </div>

                  <div className="grid gap-4 md:grid-cols-3 text-left">
                    {[
                      { label: 'Prototype in minutes', value: '< 3 min' },
                      { label: 'Built for freelancers', value: '100% guided' },
                      { label: 'Ready to share', value: 'Polished markdown' }
                    ].map((stat) => (
                      <div key={stat.label} className="rounded-2xl border border-slate-200/70 bg-white/70 px-4 py-4 shadow-sm backdrop-blur">
                        <p className="text-xl font-semibold text-slate-900">{stat.value}</p>
                        <p className="text-sm text-slate-500">{stat.label}</p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Features Grid */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-8 text-left relative">
                  {[
                    {
                      icon: Zap,
                      title: "Fast Generation",
                      desc: "Go from project details to a full proposal in under 3 minutes."
                    },
                    {
                      icon: Shield,
                      title: "Professional Templates",
                      desc: "Structured sections including scope, timeline, and legal terms."
                    },
                    {
                      icon: Clock,
                      title: "Save Hours",
                      desc: "Stop drafting from scratch. Let AI handle the heavy lifting."
                    }
                  ].map((feature, i) => (
                    <div key={i} className="bg-white/85 p-8 rounded-2xl border border-slate-100 shadow-sm hover:-translate-y-1 hover:shadow-lg transition-all">
                      <div className="w-12 h-12 bg-slate-50 rounded-xl flex items-center justify-center text-brand-600 mb-6">
                        <feature.icon size={24} />
                      </div>
                      <h3 className="text-lg font-bold text-slate-900 mb-2">{feature.title}</h3>
                      <p className="text-slate-600 leading-relaxed">{feature.desc}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Pricing Section */}
              <section id="pricing" className="py-20 border-t border-slate-100 mt-16">
                <div className="text-center mb-16">
                  <h2 className="text-4xl font-bold text-slate-900 mb-4">Simple, Transparent Pricing</h2>
                  <p className="text-slate-600">Choose the plan that works best for your freelance business.</p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-4xl mx-auto">
                  {/* Free Plan */}
                  <div className="bg-white p-8 rounded-3xl border border-slate-100 shadow-sm flex flex-col">
                    <div className="mb-8">
                      <h3 className="text-xl font-bold text-slate-900 mb-2">Free Plan</h3>
                      <div className="flex items-baseline gap-1">
                        <span className="text-4xl font-bold text-slate-900">₦0</span>
                        <span className="text-slate-500">/month</span>
                      </div>
                    </div>
                    <ul className="space-y-4 mb-10 grow">
                      <li className="flex items-center gap-3 text-slate-600">
                        <Check size={18} className="text-brand-600" />
                        3 proposals per month
                      </li>
                      <li className="flex items-center gap-3 text-slate-600">
                        <Check size={18} className="text-brand-600" />
                        AI-powered generation
                      </li>
                      <li className="flex items-center gap-3 text-slate-600">
                        <Check size={18} className="text-brand-600" />
                        Watermark footer
                      </li>
                      <li className="flex items-center gap-3 text-slate-400">
                        <X size={18} />
                        No custom branding
                      </li>
                    </ul>
                    <button 
                      onClick={() => setView('form')}
                      className="w-full py-3 px-6 rounded-xl border-2 border-slate-900 text-slate-900 font-bold hover:bg-slate-50 transition-all"
                    >
                      Get Started
                    </button>
                  </div>

                  {/* Pro Plan */}
                  <div className="bg-slate-900 p-8 rounded-3xl border border-slate-800 shadow-2xl flex flex-col relative overflow-hidden">
                    <div className="absolute top-0 right-0 bg-brand-600 text-white px-4 py-1 text-xs font-bold uppercase tracking-widest rounded-bl-xl">
                      Recommended
                    </div>
                    <div className="mb-8">
                      <h3 className="text-xl font-bold text-white mb-2">Pro Plan</h3>
                      <div className="flex items-baseline gap-1">
                        <span className="text-4xl font-bold text-white">${proPrice.usd}</span>
                        <span className="text-slate-400">/month</span>
                      </div>
                      {proPrice.ngn > 0 && (
                        <p className="text-slate-400 text-sm mt-1">≈ {formatNaira(proPrice.ngn)}, paid in Naira via Paystack</p>
                      )}
                      <p className="text-brand-500 text-sm font-semibold mt-2">Start with a 15-day free trial</p>
                    </div>
                    <ul className="space-y-4 mb-10 grow">
                      <li className="flex items-center gap-3 text-slate-300">
                        <Check size={18} className="text-brand-500" />
                        Unlimited proposals
                      </li>
                      <li className="flex items-center gap-3 text-slate-300">
                        <Check size={18} className="text-brand-500" />
                        No watermark
                      </li>
                      <li className="flex items-center gap-3 text-slate-300">
                        <Check size={18} className="text-brand-500" />
                        Custom branding (logo + signature)
                      </li>
                      <li className="flex items-center gap-3 text-slate-300">
                        <Check size={18} className="text-brand-500" />
                        Save past proposals
                      </li>
                      <li className="flex items-center gap-3 text-slate-300">
                        <Check size={18} className="text-brand-500" />
                        Template Library (Save & Reuse scopes)
                      </li>
                      <li className="flex items-center gap-3 text-slate-300">
                        <Check size={18} className="text-brand-500" />
                        Priority AI generation
                      </li>
                    </ul>
                    <button 
                      onClick={isProProfile(userProfile) ? undefined : () => openPayment('Pro')}
                      disabled={isProProfile(userProfile)}
                      className={cn(
                        "w-full py-3 px-6 rounded-xl font-bold transition-all text-center",
                        isProProfile(userProfile)
                          ? "bg-emerald-600 text-white cursor-default"
                          : "bg-brand-600 text-white hover:bg-brand-700 shadow-lg shadow-brand-600/20"
                      )}
                    >
                      {isProProfile(userProfile) ? "Active Plan" : "Go Pro"}
                    </button>
                  </div>
                </div>
              </section>
            </motion.div>
          )}

          {view === 'auth' && (
            <motion.div
              key="auth"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 1.05 }}
              className="flex items-center justify-center py-10"
            >
              <Suspense fallback={< LoadingPanel label = "Loading sign-in screen..." / >}>
                <Auth onSuccess={() => setView('form')} onBetaLogin={handleBetaLogin} />
              </Suspense>
            </motion.div>
          )}

          {view === 'form' && (
            <motion.div
              key="form"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 1.05 }}
            >
              <div className="text-center mb-12">
                <h2 className="text-3xl font-bold text-slate-900 mb-2">Create Your Proposal</h2>
                <p className="text-slate-500">Tell us about the project and we'll handle the rest.</p>
              </div>
              <Suspense fallback={< LoadingPanel label = "Loading proposal builder..." / >}>
                <ProposalForm 
                  onSubmit={handleGenerate} 
                  onBack={() => setView('landing')}
                  isGenerating={isGenerating} 
                  userProfile={userProfile}
                  user={user}
                  onUpgrade={() => {
                    setSelectedPlan({ name: 'Pro' });
                    setShowPaymentModal(true);
                  }}
                />
              </Suspense>
            </motion.div>
          )}

          {view === 'preview' && (
            <motion.div
              key="preview"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
            >
              <Suspense fallback={< LoadingPanel label = "Loading proposal preview..." / >}>
                <ProposalPreview 
                  content={generatedContent} 
                  onBack={() => setView('form')} 
                  userProfile={userProfile}
                  proposalLogo={currentLogo}
                  onContentEdit={(newContent) => {
                    setGeneratedContent(newContent);
                  }}
                  onUpgrade={() => {
                    setSelectedPlan({ name: 'Pro' });
                    setShowPaymentModal(true);
                  }}
                />
              </Suspense>
            </motion.div>
          )}

          {view === 'profile' && user && (
            <motion.div
              key="profile"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95 }}
            >
              <Suspense fallback={< LoadingPanel label = "Loading dashboard..." / >}>
                <Profile 
                  user={user} 
                  userProfile={userProfile} 
                  onBack={() => setView('landing')}
                  onViewProposal={(content) => {
                    setGeneratedContent(content);
                    setView('preview');
                  }}
                  onUpdateProfile={(updated) => {
                    setBetaProfile(updated);
                    localStorage.setItem('beta_tester_profile', JSON.stringify(updated));
                  }}
                  onUpgrade={() => {
                    setSelectedPlan({ name: 'Pro' });
                    setShowPaymentModal(true);
                  }}
                />
              </Suspense>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Payment Modal */}
      {showPaymentModal && selectedPlan && user && (
        <Suspense fallback={null}>
          <PaymentModal
            email={user.email || ''}
            uid={user.uid}
            plan={selectedPlan.name}
            price={proPrice}
            onClose={() => setShowPaymentModal(false)}
          />
        </Suspense>
      )}

      {/* Simple Footer */}
      <footer className="border-t border-slate-100 bg-white py-12">
        <div className="max-w-7xl mx-auto px-4 text-center">
          <div className="flex items-center justify-center gap-2 mb-4">
            <div className="w-6 h-6 bg-slate-900 rounded flex items-center justify-center text-white text-xs font-bold">P</div>
            <span className="font-bold text-slate-900">PropelAI</span>
          </div>
          <p className="text-slate-500 text-sm">
            © {new Date().getFullYear()} PropelAI. Built for freelancers who value their time.
          </p>
        </div>
      </footer>
    </div>
  );
}
