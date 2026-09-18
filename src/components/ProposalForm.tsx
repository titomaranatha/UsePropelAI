import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ChevronRight, ChevronLeft, Send, Sparkles, User, Briefcase, Calendar, DollarSign, CheckCircle, MessageSquare, Layout, Rocket, Palette, Megaphone, Upload, Bookmark, Lock, Save, Trash2, FolderUp, X as CloseIcon } from 'lucide-react';
import { ProposalData } from '../types';
import { cn, isProProfile } from '../lib/utils';
import { db } from '../firebase';
import { collection, addDoc, onSnapshot, query, where, deleteDoc, doc, orderBy } from 'firebase/firestore';

interface ProposalFormProps {
  onSubmit: (data: ProposalData & { logoBase64?: string }) => void;
  onBack?: () => void;
  isGenerating: boolean;
  userProfile?: { role: string; displayName?: string; logoUrl?: string; brandColor?: string } | null;
  user?: { uid: string; email: string | null } | null;
  onUpgrade?: () => void;
}

const STEPS = [
  { id: 'template', title: 'Start', icon: Layout },
  { id: 'client', title: 'Client Info', icon: User },
  { id: 'project', title: 'Project Details', icon: Briefcase },
  { id: 'logistics', title: 'Timeline & Budget', icon: Calendar },
  { id: 'deliverables', title: 'Deliverables', icon: CheckCircle },
  { id: 'tone', title: 'Final Touches', icon: MessageSquare },
];

const TEMPLATES = [
  {
    id: 'web',
    title: 'Web Design',
    description: 'Modern responsive website from scratch',
    icon: Layout,
    data: {
      projectType: 'Web Design',
      projectDescription: 'Creation of a modern, responsive website tailored to business goals. Includes SEO optimization and mobile-first design.',
      timeline: '4-8 weeks',
      budgetRange: '$3,000 - $7,000',
      deliverables: '- UI/UX Design Mocks\n- Fully Responsive Website\n- Content Management System (CMS) setup\n- Basic SEO Implementation',
      tone: 'Premium'
    }
  },
  {
    id: 'branding',
    title: 'Branding & Identity',
    description: 'Logo, colors, and full visual system',
    icon: Palette,
    data: {
      projectType: 'Branding',
      projectDescription: 'Developing a cohesive visual brand identity that communicates brand values. Includes logo design and visual assets.',
      timeline: '3-4 weeks',
      budgetRange: '$2,000 - $4,500',
      deliverables: '- Primary & Secondary Logos\n- Brand Color Palette & Typography\n- Style Guide Document\n- Social Media Identity Assets',
      tone: 'Premium'
    }
  },
  {
    id: 'marketing',
    title: 'Marketing Strategy',
    description: 'Lead generation and brand growth',
    icon: Megaphone,
    data: {
      projectType: 'Marketing',
      projectDescription: 'Comprehensive marketing campaign focused on lead generation and brand awareness across digital channels.',
      timeline: 'Monthly Retainer',
      budgetRange: '$1,500 - $3,000 / month',
      deliverables: '- Marketing Strategy Audit\n- Ad Campaign Management\n- Bi-weekly Performance Reports\n- Content Creation Calendar',
      tone: 'Formal'
    }
  },
  {
    id: 'custom',
    title: 'Custom Project',
    description: 'Start from a blank slate',
    icon: Rocket,
    data: {
      projectType: 'Web Design',
      projectDescription: '',
      timeline: '',
      budgetRange: '',
      deliverables: '',
      tone: 'Formal'
    }
  }
];

export default function ProposalForm({ onSubmit, onBack, isGenerating, userProfile, user, onUpgrade }: ProposalFormProps) {
  const [currentStep, setCurrentStep] = useState(0);
  const [logoBase64, setLogoBase64] = useState<string | null>(null);
  const [formData, setFormData] = useState<ProposalData>({
    clientName: '',
    clientCompany: '',
    projectType: 'Web Design',
    projectDescription: '',
    timeline: '',
    budgetRange: '',
    deliverables: '',
    tone: 'Formal',
    creatorEmail: '',
    creatorContact: '',
  });

  const [activeTab, setActiveTab] = useState<'starter' | 'library'>('starter');
  const [userTemplates, setUserTemplates] = useState<any[]>([]);
  const [loadingTemplates, setLoadingTemplates] = useState(false);
  const [isSavingTemplate, setIsSavingTemplate] = useState(false);
  const [newTemplateTitle, setNewTemplateTitle] = useState('');
  const [showSaveTemplateModal, setShowSaveTemplateModal] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error', text: string } | null>(null);

  useEffect(() => {
    if (user?.email && !formData.creatorEmail) {
      setFormData(prev => ({ ...prev, creatorEmail: user.email || '' }));
    }
  }, [user]);

  useEffect(() => {
    if (!user) {
      setUserTemplates([]);
      return;
    }

    if (user.uid === 'beta_tester') {
      const stored = localStorage.getItem('custom_templates');
      if (stored) {
        try {
          setUserTemplates(JSON.parse(stored));
        } catch {
          setUserTemplates([]);
        }
      } else {
        const initialMocks = [
          {
            id: 'mock_tpl_1',
            title: 'SaaS Web Platform',
            projectType: 'Web Design',
            projectDescription: 'Building a modern NextJS/React software application web landing page and interactive platform complete with stripe portals, dark mode themes, and beautiful micro-animations.',
            deliverables: '- High-fidelity layout models in Figma\n- SEO-optimized responsive website code\n- Dynamic contact form & Mailchimp automation',
            createdAt: new Date().toISOString()
          }
        ];
        setUserTemplates(initialMocks);
        localStorage.setItem('custom_templates', JSON.stringify(initialMocks));
      }
      return;
    }

    setLoadingTemplates(true);
    const q = query(
      collection(db, 'templates'),
      where('userId', '==', user.uid),
      orderBy('createdAt', 'desc')
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const docs = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
      setUserTemplates(docs);
      setLoadingTemplates(false);
    }, (error) => {
      console.error('Error fetching templates:', error);
      setLoadingTemplates(false);
    });

    return () => unsubscribe();
  }, [user]);

  const handleSaveAsTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTemplateTitle.trim()) {
      setStatusMessage({ type: 'error', text: 'Template title is required.' });
      return;
    }

    setIsSavingTemplate(true);
    setStatusMessage(null);

    const templateData = {
      userId: user?.uid || 'beta_tester',
      title: newTemplateTitle,
      projectType: formData.projectType,
      projectDescription: formData.projectDescription,
      deliverables: formData.deliverables,
      createdAt: new Date().toISOString()
    };

    try {
      if (!user || user.uid === 'beta_tester') {
        const stored = localStorage.getItem('custom_templates');
        const list = stored ? JSON.parse(stored) : [];
        const newTpl = { id: `tpl_${Date.now()}`, ...templateData };
        const updated = [newTpl, ...list];
        setUserTemplates(updated);
        localStorage.setItem('custom_templates', JSON.stringify(updated));
      } else {
        await addDoc(collection(db, 'templates'), templateData);
      }

      setStatusMessage({ type: 'success', text: 'Template saved successfully!' });
      setNewTemplateTitle('');
      setTimeout(() => {
        setShowSaveTemplateModal(false);
        setStatusMessage(null);
      }, 1500);
    } catch (err: any) {
      console.error(err);
      setStatusMessage({ type: 'error', text: 'Failed to save template.' });
    } finally {
      setIsSavingTemplate(false);
    }
  };

  const handleDeleteTemplate = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      if (!user || user.uid === 'beta_tester') {
        const updated = userTemplates.filter(t => t.id !== id);
        setUserTemplates(updated);
        localStorage.setItem('custom_templates', JSON.stringify(updated));
      } else {
        await deleteDoc(doc(db, 'templates', id));
      }
    } catch (err) {
      console.error('Failed to delete template:', err);
    }
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setLogoBase64(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const updateField = (field: keyof ProposalData, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const nextStep = () => {
    if (currentStep < STEPS.length - 1) {
      setCurrentStep(prev => prev + 1);
    } else {
      onSubmit({ ...formData, logoBase64: logoBase64 || undefined });
    }
  };

  const prevStep = () => {
    if (currentStep > 0) {
      setCurrentStep(prev => prev - 1);
    } else if (onBack) {
      onBack();
    }
  };

  const isStepValid = () => {
    switch (currentStep) {
      case 0: return true; // Template selection is always valid
      case 1: return formData.clientName && formData.clientCompany;
      case 2: return formData.projectDescription;
      case 3: return formData.timeline && formData.budgetRange;
      case 4: return formData.deliverables;
      default: return true;
    }
  };

  const selectTemplate = (templateData: any) => {
    setFormData(prev => ({
      ...prev,
      ...templateData,
      clientName: prev.clientName, // Preserve name/company if user goes back to pick new template
      clientCompany: prev.clientCompany
    }));
    nextStep();
  };

  return (
    <div className="max-w-2xl mx-auto bg-white rounded-2xl shadow-xl border border-slate-100 overflow-hidden">
      {/* Progress Bar */}
      <div className="flex border-b border-slate-100">
        {STEPS.map((step, idx) => (
          <div
            key={step.id}
            className={cn(
              "flex-1 py-4 flex flex-col items-center gap-1 transition-colors relative",
              idx <= currentStep ? "text-brand-600" : "text-slate-400"
            )}
          >
            <step.icon size={18} />
            <span className="text-[10px] font-semibold uppercase tracking-wider hidden sm:block">
              {step.title}
            </span>
            {idx === currentStep && (
              <motion.div
                layoutId="activeStep"
                className="absolute bottom-0 left-0 right-0 h-0.5 bg-brand-600"
              />
            )}
          </div>
        ))}
      </div>

      <div className="p-8 min-h-[400px]">
        <AnimatePresence mode="wait">
          <motion.div
            key={currentStep}
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            transition={{ duration: 0.2 }}
          >
            {currentStep === 0 && (
              <div className="space-y-6">
                <div className="text-center mb-6">
                  <h2 className="text-2xl font-bold text-slate-800">Choose a starting point</h2>
                  <p className="text-slate-500">Pick a template or use your saved workspace.</p>
                </div>

                {/* Two Main Tabs */}
                <div className="flex border-b border-slate-100 mb-6">
                  <button
                    type="button"
                    onClick={() => setActiveTab('starter')}
                    className={cn(
                      "flex-1 pb-3 text-sm font-semibold transition-all border-b-2 relative",
                      activeTab === 'starter' ? "border-brand-600 text-brand-600" : "border-transparent text-slate-400 hover:text-slate-600"
                    )}
                  >
                    Starter Presets
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('library')}
                    className={cn(
                      "flex-1 pb-3 text-sm font-semibold transition-all border-b-2 relative flex items-center justify-center gap-1.5",
                      activeTab === 'library' ? "border-brand-600 text-brand-600" : "border-transparent text-slate-400 hover:text-slate-600"
                    )}
                  >
                    My Saved Templates
                    {!isProProfile(userProfile) && (
                      <span className="px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[8px] font-extrabold uppercase tracking-widest flex items-center gap-0.5">
                        <Lock size={8} /> Pro
                      </span>
                    )}
                  </button>
                </div>

                {activeTab === 'starter' ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {TEMPLATES.map((template) => (
                      <button
                        key={template.id}
                        type="button"
                        onClick={() => selectTemplate(template.data)}
                        className={cn(
                          "flex items-start text-left gap-4 p-5 rounded-2xl border transition-all group",
                          template.id === 'custom'
                            ? "bg-slate-900 border-slate-800 hover:bg-slate-800 text-white shadow-xl shadow-slate-900/10 scale-[1.01]"
                            : "border-slate-100 bg-white hover:border-brand-200 hover:bg-brand-50/50 text-slate-900"
                        )}
                      >
                        <div className={cn(
                          "w-12 h-12 rounded-xl flex items-center justify-center shadow-sm transition-all",
                          template.id === 'custom'
                            ? "bg-slate-800 text-brand-400 group-hover:bg-slate-700"
                            : "bg-slate-50 text-slate-400 group-hover:bg-white group-hover:text-brand-600"
                        )}>
                          <template.icon size={24} />
                        </div>
                        <div>
                          <h3 className={cn("font-bold", template.id === 'custom' ? "text-white" : "text-slate-900")}>
                            {template.title}
                          </h3>
                          <p className={cn("text-sm leading-relaxed", template.id === 'custom' ? "text-slate-300" : "text-slate-500")}>
                            {template.description}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                ) : (
                  <div>
                    {!isProProfile(userProfile) ? (
                      <div className="bg-slate-50 border border-slate-100 rounded-2xl p-8 text-center shadow-inner relative overflow-hidden">
                        <div className="absolute top-0 right-0 bg-brand-600 text-white px-3.5 py-1 text-[8px] font-extrabold uppercase tracking-widest rounded-bl-xl shadow-sm">
                          PRO EXCLUSIVE
                        </div>
                        <div className="w-12 h-12 bg-white rounded-2xl shadow-md border border-slate-150 flex items-center justify-center text-brand-600 mx-auto mb-4">
                          <Bookmark size={22} className="animate-pulse" />
                        </div>
                        <h3 className="font-bold text-slate-900 text-base">Custom Template Library</h3>
                        <p className="text-slate-600 text-xs max-w-sm mx-auto mt-2 mb-6 leading-relaxed">
                          Save and instantly reuse your custom structures, scopes, deliverables, or project descriptions to pitch clients 2x faster.
                        </p>
                        <button
                          type="button"
                          onClick={onUpgrade}
                          className="py-3 px-6 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold transition-all shadow-md inline-flex items-center gap-1.5 hover:scale-[1.02]"
                        >
                          <Lock size={12} />
                          Upgrade to Pro Plan ($7/mo)
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {loadingTemplates ? (
                          <div className="flex flex-col items-center justify-center py-12">
                            <div className="w-8 h-8 border-2 border-brand-200 border-t-brand-600 rounded-full animate-spin"></div>
                            <p className="text-slate-400 text-xs mt-3 font-semibold">Loading custom templates...</p>
                          </div>
                        ) : userTemplates.length > 0 ? (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            {userTemplates.map((template) => (
                              <button
                                key={template.id}
                                type="button"
                                onClick={() => selectTemplate(template)}
                                className="flex items-start text-left gap-4 p-5 rounded-2xl border border-slate-150 bg-white hover:border-brand-200 hover:bg-brand-50/50 text-slate-900 transition-all group relative w-full"
                              >
                                <div className="w-12 h-12 rounded-xl bg-slate-50 text-slate-400 group-hover:bg-white group-hover:text-brand-600 flex items-center justify-center shadow-sm transition-all shrink-0">
                                  <Bookmark size={22} />
                                </div>
                                <div className="flex-1 min-w-0 pr-6">
                                  <h3 className="font-bold text-slate-950 text-sm truncate">
                                    {template.title}
                                  </h3>
                                  <p className="text-[10px] uppercase font-bold tracking-wider text-brand-600 mt-0.5">
                                    {template.projectType || 'Custom Project'}
                                  </p>
                                  <p className="text-xs text-slate-500 mt-1 line-clamp-2 leading-relaxed">
                                    {template.projectDescription}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={(e) => handleDeleteTemplate(template.id, e)}
                                  className="absolute top-4 right-4 p-1.5 text-slate-350 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition-all opacity-0 group-hover:opacity-100"
                                  title="Delete Template"
                                >
                                  <Trash2 size={14} />
                                </button>
                              </button>
                            ))}
                          </div>
                        ) : (
                          <div className="bg-slate-50 rounded-2xl border border-dashed border-slate-200 py-12 px-6 text-center">
                            <div className="w-10 h-10 bg-white rounded-xl flex items-center justify-center text-slate-400 mx-auto mb-3 border border-slate-100 shadow-sm">
                              <Bookmark size={18} />
                            </div>
                            <h4 className="font-bold text-slate-800 text-sm">Your template library is empty</h4>
                            <p className="text-slate-500 text-xs max-w-xs mx-auto mt-1 leading-relaxed">
                              Customize a proposal and click "Save Template" on the final step to populate your reusable workspace library.
                            </p>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {currentStep === 1 && (
              <div className="space-y-6">
                <div className="border-b border-slate-100 pb-4">
                  <h2 className="text-2xl font-bold text-slate-800">Who is this for?</h2>
                  <p className="text-slate-500 text-xs mt-1">Specify client information below.</p>
                </div>
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Client Name</label>
                    <input
                      type="text"
                      value={formData.clientName}
                      onChange={(e) => updateField('clientName', e.target.value)}
                      placeholder="e.g. Jane Doe"
                      className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none transition-all"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Company Name</label>
                    <input
                      type="text"
                      value={formData.clientCompany}
                      onChange={(e) => updateField('clientCompany', e.target.value)}
                      placeholder="e.g. Acme Corp"
                      className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none transition-all"
                    />
                  </div>

                  <div className="pt-6 border-t border-slate-100">
                    <h3 className="text-lg font-bold text-slate-800 mb-1">Your Contact Details</h3>
                    <p className="text-slate-500 text-xs mb-4">Provide details for the client to contact you back regarding this proposal.</p>
                    
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">Your Email</label>
                        <input
                          type="email"
                          value={formData.creatorEmail || ''}
                          onChange={(e) => updateField('creatorEmail', e.target.value)}
                          placeholder="your.email@example.com"
                          className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none transition-all"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">Other Contact Info</label>
                        <input
                          type="text"
                          value={formData.creatorContact || ''}
                          onChange={(e) => updateField('creatorContact', e.target.value)}
                          placeholder="e.g. +1 (555) 012-3456 or portfolio.com"
                          className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none transition-all"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {currentStep === 2 && (
              <div className="space-y-6">
                <h2 className="text-2xl font-bold text-slate-800">What's the project?</h2>
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Project Type</label>
                    <select
                      value={formData.projectType}
                      onChange={(e) => updateField('projectType', e.target.value)}
                      className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none transition-all appearance-none bg-white"
                    >
                      <option>Web Design</option>
                      <option>UI/UX Design</option>
                      <option>Graphic Design</option>
                      <option>Branding</option>
                      <option>Copywriting</option>
                      <option>Development</option>
                      <option>Marketing</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Project Description</label>
                    <textarea
                      rows={4}
                      value={formData.projectDescription}
                      onChange={(e) => updateField('projectDescription', e.target.value)}
                      placeholder="Briefly describe the project goals and challenges..."
                      className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none transition-all resize-none"
                    />
                  </div>
                </div>
              </div>
            )}

            {currentStep === 3 && (
              <div className="space-y-6">
                <h2 className="text-2xl font-bold text-slate-800">Logistics</h2>
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Timeline</label>
                    <input
                      type="text"
                      value={formData.timeline}
                      onChange={(e) => updateField('timeline', e.target.value)}
                      placeholder="e.g. 4-6 weeks"
                      className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none transition-all"
                    />
                    <p className="text-xs text-slate-500 mt-1.5">
                      Specifying the duration in weeks enables a cleaner phase-by-phase breakdown.
                    </p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Budget Range</label>
                    <input
                      type="text"
                      value={formData.budgetRange}
                      onChange={(e) => updateField('budgetRange', e.target.value)}
                      placeholder="e.g. $2,000 - $3,500"
                      className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none transition-all"
                    />
                  </div>
                </div>
              </div>
            )}

            {currentStep === 4 && (
              <div className="space-y-6">
                <h2 className="text-2xl font-bold text-slate-800">What are you delivering?</h2>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Key Deliverables</label>
                  <textarea
                    rows={6}
                    value={formData.deliverables}
                    onChange={(e) => updateField('deliverables', e.target.value)}
                    placeholder="List the main items (e.g. 5-page website, Logo set, Style guide...)"
                    className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none transition-all resize-none"
                  />
                </div>
              </div>
            )}

            {currentStep === 5 && (
              <div className="space-y-8">
                <div>
                  <h2 className="text-2xl font-bold text-slate-800 mb-2">Tone & Style</h2>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    {(['Formal', 'Friendly', 'Premium'] as const).map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => updateField('tone', t)}
                        className={cn(
                          "p-4 rounded-xl border-2 transition-all text-center",
                          formData.tone === t
                            ? "border-brand-600 bg-brand-50 text-brand-700"
                            : "border-slate-100 hover:border-slate-200 text-slate-600"
                        )}
                      >
                        <span className="block font-bold">{t}</span>
                        <span className="text-xs opacity-70">
                          {t === 'Formal' && 'Professional & direct'}
                          {t === 'Friendly' && 'Approachable & warm'}
                          {t === 'Premium' && 'High-end & exclusive'}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                 <div className="pt-6 border-t border-slate-100">
                  <h3 className="text-lg font-bold text-slate-800 mb-4">Proposal Logo (Optional)</h3>
                  <div className="flex items-center gap-6">
                    <div className="w-24 h-24 bg-slate-50 border-2 border-dashed border-slate-200 rounded-2xl flex items-center justify-center overflow-hidden relative group">
                      {logoBase64 ? (
                        <>
                          <img src={logoBase64} alt="Proposal Logo" className="w-full h-full object-contain" />
                          <button 
                            type="button"
                            onClick={() => setLogoBase64(null)}
                            className="absolute top-1 right-1 p-1 bg-white/80 hover:bg-white rounded-full shadow-sm text-red-500 opacity-0 group-hover:opacity-100 transition-opacity"
                          >
                            <CloseIcon size={14} />
                          </button>
                        </>
                      ) : (
                        <Upload size={24} className="text-slate-300" />
                      )}
                    </div>
                    <div className="flex-1">
                      <p className="text-sm text-slate-500 mb-3">Upload a logo specifically for this proposal. If left blank, your default brand logo will be used.</p>
                      <label className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-700 hover:bg-slate-50 cursor-pointer transition-all shadow-sm">
                        <Upload size={16} />
                        Choose Image
                        <input type="file" accept="image/*" onChange={handleLogoUpload} className="hidden" />
                      </label>
                    </div>
                  </div>
                </div>

                {/* Template Library Saving Section */}
                <div className="pt-6 border-t border-slate-100">
                  <div className="bg-slate-50 border border-slate-100 rounded-2xl p-5 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 relative overflow-hidden">
                    <div className="space-y-1">
                      <h4 className="text-sm font-bold text-slate-950 flex items-center gap-1.5">
                        <Bookmark size={15} className="text-brand-600" />
                        Save as Custom Template
                      </h4>
                      <p className="text-xs text-slate-500 leading-relaxed">Preserve this configuration (type, description, deliverables) for future pitches.</p>
                    </div>
                    {isProProfile(userProfile) ? (
                      <button
                        type="button"
                        onClick={() => {
                          setStatusMessage(null);
                          setShowSaveTemplateModal(true);
                        }}
                        className="py-2.5 px-4 rounded-xl bg-white border border-slate-200 hover:border-brand-500 text-slate-700 hover:text-brand-700 text-xs font-bold transition-all shadow-sm flex items-center gap-1.5 focus:ring-2 focus:ring-brand-200 outline-none"
                      >
                        <Save size={13} />
                        Save Template
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={onUpgrade}
                        className="py-2.5 px-4 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-850 text-xs font-extrabold transition-all flex items-center gap-1.5 shadow-sm"
                      >
                        <Lock size={12} />
                        Unlock Template Library
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      <div className="p-6 bg-slate-50 border-t border-slate-100 flex justify-between items-center">
        <button
          type="button"
          onClick={prevStep}
          disabled={isGenerating}
          className="flex items-center gap-2 px-4 py-2 text-slate-600 font-medium disabled:opacity-30 hover:text-slate-900 transition-colors"
        >
          <ChevronLeft size={20} />
          Back
        </button>
        <button
          type="button"
          onClick={nextStep}
          disabled={!isStepValid() || isGenerating}
          className={cn(
            "flex items-center gap-2 px-6 py-3 rounded-xl font-bold transition-all shadow-lg",
            isGenerating 
              ? "bg-slate-400 cursor-not-allowed" 
              : "bg-slate-900 hover:bg-slate-800 text-white shadow-slate-900/20"
          )}
        >
          {isGenerating ? (
            <>
              <Sparkles className="animate-pulse" size={20} />
              Generating...
            </>
          ) : currentStep === STEPS.length - 1 ? (
            <>
              Generate Proposal
              <Send size={20} />
            </>
          ) : (
            <>
              Next
              <ChevronRight size={20} />
            </>
          )}
        </button>
      </div>

      {/* Save Template Modal Overlay */}
      {showSaveTemplateModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div 
            onClick={() => setShowSaveTemplateModal(false)} 
            className="absolute inset-0 bg-slate-950/60 backdrop-blur-xs transition-opacity duration-300" 
          />
          <div className="bg-white rounded-3xl p-6 max-w-md w-full border border-slate-100 shadow-2xl relative z-10 space-y-4 animate-scale-in">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <Bookmark size={18} className="text-brand-600 animate-pulse" />
                Save Custom Template
              </h3>
              <button 
                type="button"
                onClick={() => setShowSaveTemplateModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-50 transition-all"
              >
                <CloseIcon size={16} />
              </button>
            </div>
            <p className="text-slate-500 text-xs leading-relaxed">
              Name this setup (e.g. "Full-Stack Web App Scope") to store it inside your Template Library. Selecting this template in Step 1 will instantly prefill all details, budget items, and deliverables.
            </p>
            <form onSubmit={handleSaveAsTemplate} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">Template Title</label>
                <input
                  type="text"
                  required
                  value={newTemplateTitle}
                  onChange={(e) => setNewTemplateTitle(e.target.value)}
                  placeholder="e.g. Standard SaaS Platform Design"
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none text-sm text-slate-800 transition-all"
                />
              </div>
              
              {statusMessage && (
                <div className={cn(
                  "p-3 rounded-xl text-xs font-semibold animate-fade-in border flex items-center gap-2",
                  statusMessage.type === 'success' 
                    ? "bg-emerald-50 text-emerald-800 border-emerald-100" 
                    : "bg-rose-50 text-rose-800 border-rose-105"
                )}>
                  <div className={cn(
                    "w-1.5 h-1.5 rounded-full shrink-0",
                    statusMessage.type === 'success' ? "bg-emerald-500" : "bg-rose-500"
                  )} />
                  {statusMessage.text}
                </div>
              )}

              <div className="flex gap-2 justify-end pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowSaveTemplateModal(false)}
                  className="px-4 py-2.5 text-xs font-bold text-slate-600 bg-slate-50 hover:bg-slate-100 rounded-xl transition-all border border-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingTemplate}
                  className="px-5 py-2.5 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-xl flex items-center gap-1.5 shadow-md disabled:bg-slate-400 disabled:cursor-not-allowed transition-all"
                >
                  {isSavingTemplate ? 'Saving...' : 'Save As Template'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
