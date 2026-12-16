import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  User, Shield, FileText, Clock, ChevronRight, Save, 
  AlertCircle, CheckCircle2, ArrowLeft, Trash2, Search, 
  Eye, Download, Copy, Check, X, ExternalLink, Edit2, Filter 
} from 'lucide-react';
import Markdown from 'react-markdown';
import { jsPDF } from 'jspdf';
import html2canvas from 'html2canvas';

import { db, handleFirestoreError, OperationType } from '../firebase';
import { doc, updateDoc, deleteDoc, collection, query, where, onSnapshot, orderBy } from 'firebase/firestore';
import { cn, isProProfile, getRemainingTrialDays } from '../lib/utils';

interface ProfileProps {
  user: { uid: string, email: string | null };
  userProfile: { role: string, displayName?: string, logoUrl?: string, brandColor?: string, isTrialExpired?: boolean, trialEndsAt?: string, proExpiresAt?: string } | null;
  onViewProposal: (content: string) => void;
  onBack: () => void;
  onUpdateProfile?: (profile: { displayName?: string, logoUrl?: string, brandColor?: string }) => void;
  onUpgrade?: () => void;
}

interface Proposal {
  id: string;
  clientName: string;
  clientCompany: string;
  projectType: string;
  content: string;
  createdAt: string;
}

export default function Profile({ user, userProfile, onViewProposal, onBack, onUpdateProfile, onUpgrade }: ProfileProps) {
  // Settings / Profile state
  const [displayName, setDisplayName] = useState(userProfile?.displayName || '');
  const [logoUrl, setLogoUrl] = useState(userProfile?.logoUrl || '');
  const [brandColor, setBrandColor] = useState(userProfile?.brandColor || '#4F46E5');
  const [isUpdating, setIsUpdating] = useState(false);
  const [profileMessage, setProfileMessage] = useState<{ type: 'success' | 'error', text: string } | null>(null);

  // Proposals state
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [loadingProposals, setLoadingProposals] = useState(true);

  // Dashboard Search & Filters state
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProjectType, setSelectedProjectType] = useState('All');

  // Quick View Drawer & Edit state
  const [selectedProposal, setSelectedProposal] = useState<Proposal | null>(null);
  const [isDrawerEditing, setIsDrawerEditing] = useState(false);
  const [editClientName, setEditClientName] = useState('');
  const [editClientCompany, setEditClientCompany] = useState('');
  const [editProjectType, setEditProjectType] = useState('');
  const [editContent, setEditContent] = useState('');
  
  // Action status indicators
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [drawerMsg, setDrawerMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const drawerPreviewRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (userProfile?.displayName) {
      setDisplayName(userProfile.displayName);
    }
    if (userProfile?.logoUrl) {
      setLogoUrl(userProfile.logoUrl);
    }
    if (userProfile?.brandColor) {
      setBrandColor(userProfile.brandColor);
    }
  }, [userProfile]);

  useEffect(() => {
    if (user.uid === 'beta_tester') {
      const mockProps = [
        {
          id: 'mock_1',
          clientName: 'Acme Exploration Ltd',
          clientCompany: 'Acme Corp',
          projectType: 'Web Design',
          content: '## Web Design Proposal for Acme Corp\n\n### Objective\nCreate a gorgeous, modern corporate website that enhances lead generation and positions Acme Corp as an industry leader.\n\n### Scope of Work\n- Custom tailored UI/UX Figma models\n- Responsive Tailwind CSS / React single page build\n- Mobile-first optimization with pristine speed index score\n- Automated SEO schemas and analytics integration\n\n### Deliverables\n- Full responsive front-end codebase\n- Automated pipeline deployment configurations\n\n### Timeline & Budget\n- Duration: 4 weeks\n- Total Investment: $5,500',
          createdAt: new Date(Date.now() - 43200000).toISOString() // 12h ago
        },
        {
          id: 'mock_2',
          clientName: 'Initech Core Software Integration',
          clientCompany: 'Initech Inc',
          projectType: 'Mobile App Development',
          content: '## Cross-Platform Mobile Application Proposal\n\n### Overview\nDesign and build a native-feeling mobile companion app for iOS and Android using React Native to simplify field diagnostics.\n\n### Core Features\n- Real-time offline synchronization of diagnosis reports\n- Custom hardware Bluetooth device interfacing\n- Seamless OAuth authentication workflows\n\n### Timeline & Payment\n- Phases: 8 Weeks (Week 1-2 UI/UX, Week 3-6 Development, Week 7-8 QA)\n- Milestone payments structures (50% upfront, 25% prototype, 25% launch)',
          createdAt: new Date(Date.now() - 172800000).toISOString() // 2 days ago
        }
      ];
      
      // Load saved mocks if some exist in localStorage
      const storedMocks = localStorage.getItem('beta_tester_proposals');
      if (storedMocks) {
        try {
          setProposals(JSON.parse(storedMocks));
        } catch {
          setProposals(mockProps);
        }
      } else {
        setProposals(mockProps);
        localStorage.setItem('beta_tester_proposals', JSON.stringify(mockProps));
      }
      setLoadingProposals(false);
      return;
    }

    const q = query(
      collection(db, 'proposals'),
      where('userId', '==', user.uid),
      orderBy('createdAt', 'desc')
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const docs = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as Proposal[];
      setProposals(docs);
      setLoadingProposals(false);
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, `proposals`);
    });

    return () => unsubscribe();
  }, [user.uid]);

  // Handle opening of quick view drawer
  const handleOpenDrawer = (proposal: Proposal) => {
    setSelectedProposal(proposal);
    setEditClientName(proposal.clientName);
    setEditClientCompany(proposal.clientCompany);
    setEditProjectType(proposal.projectType);
    setEditContent(proposal.content);
    setIsDrawerEditing(false); // Default to viewing
    setDrawerMsg(null);
  };

  // Close Drawer
  const handleCloseDrawer = () => {
    setSelectedProposal(null);
    setIsDrawerEditing(false);
    setDrawerMsg(null);
  };

  // Update Settings Profile Form
  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsUpdating(true);
    setProfileMessage(null);

    if (user.uid === 'beta_tester') {
      setTimeout(() => {
        if (onUpdateProfile) {
          onUpdateProfile({ displayName, logoUrl, brandColor });
        }
        setProfileMessage({ type: 'success', text: 'Profile updated successfully! (Sandbox Mode)' });
        setIsUpdating(false);
      }, 500);
      return;
    }

    try {
      await updateDoc(doc(db, 'users', user.uid), {
        displayName: displayName,
        logoUrl: logoUrl,
        brandColor: brandColor
      });
      setProfileMessage({ type: 'success', text: 'Profile updated successfully!' });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${user.uid}`);
      setProfileMessage({ type: 'error', text: 'Failed to update profile.' });
    } finally {
      setIsUpdating(false);
    }
  };

  // Delete Proposal
  const handleDeleteProposal = async (id: string, fromDrawer: boolean = false) => {
    try {
      if (user.uid === 'beta_tester') {
        const updated = proposals.filter(p => p.id !== id);
        setProposals(updated);
        localStorage.setItem('beta_tester_proposals', JSON.stringify(updated));
      } else {
        await deleteDoc(doc(db, 'proposals', id));
      }

      if (fromDrawer) {
        handleCloseDrawer();
      }
      setDeleteConfirmId(null);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `proposals/${id}`);
      alert('Failed to delete proposal.');
    }
  };

  // Save changes from within standard drawer edit pane
  const handleSaveDrawerContent = async () => {
    if (!selectedProposal) return;
    if (!editClientName.trim() || !editClientCompany.trim() || !editContent.trim()) {
      setDrawerMsg({ type: 'error', text: 'Clients name, company and content cannot be blank.' });
      return;
    }

    try {
      const updatedProp = {
        userId: user.uid,
        clientName: editClientName,
        clientCompany: editClientCompany,
        projectType: editProjectType,
        content: editContent,
        createdAt: selectedProposal.createdAt // Preserve creation time
      };

      if (user.uid === 'beta_tester') {
        const updated = proposals.map(p => p.id === selectedProposal.id ? { ...p, ...updatedProp } : p);
        setProposals(updated);
        localStorage.setItem('beta_tester_proposals', JSON.stringify(updated));
      } else {
        await updateDoc(doc(db, 'proposals', selectedProposal.id), updatedProp);
      }

      // Update local quick review object focus
      setSelectedProposal({
        ...selectedProposal,
        ...updatedProp
      });
      setIsDrawerEditing(false);
      setDrawerMsg({ type: 'success', text: 'Saved successfully!' });
      setTimeout(() => setDrawerMsg(null), 3000);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `proposals/${selectedProposal.id}`);
      setDrawerMsg({ type: 'error', text: 'Failed to save changes.' });
    }
  };

  // Export proposal inside Quick View drawer to PDF
  const handleDrawerExportPDF = async () => {
    if (!drawerPreviewRef.current) return;
    setPdfLoading(true);
    
    try {
      const canvas = await html2canvas(drawerPreviewRef.current, {
        scale: 2,
        useCORS: true,
        logging: false,
      });
      
      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF('p', 'mm', 'a4');
      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = pdf.internal.pageSize.getHeight();
      const imgWidth = canvas.width;
      const imgHeight = canvas.height;
      const ratio = Math.min(pdfWidth / imgWidth, pdfHeight / imgHeight);
      const imgX = (pdfWidth - imgWidth * ratio) / 2;
      const imgY = 10;

      pdf.addImage(imgData, 'PNG', imgX, imgY, imgWidth * ratio, imgHeight * ratio);
      pdf.save(`${selectedProposal?.clientName.replace(/\s+/g, '_')}_Proposal.pdf`);
    } catch (err) {
      console.error('PDF export failed:', err);
      alert('Failed to generate PDF.');
    } finally {
      setPdfLoading(false);
    }
  };

  // Quick Copy markdown to system clipboard
  const handleQuickCopy = (proposal: Proposal) => {
    navigator.clipboard.writeText(proposal.content);
    setCopiedId(proposal.id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  // Extract all unique project types to populate the category selection list
  const docProjectTypes = Array.from(new Set(proposals.map(p => p.projectType))).filter(Boolean);
  const categories = ['All', ...docProjectTypes];

  // Perform client side search / filtering
  const filteredProposals = proposals.filter((p) => {
    const term = searchQuery.toLowerCase();
    const queryMatches = 
      p.clientName.toLowerCase().includes(term) ||
      p.clientCompany.toLowerCase().includes(term) ||
      p.projectType.toLowerCase().includes(term) ||
      p.content.toLowerCase().includes(term);

    const typeMatches = selectedProjectType === 'All' || p.projectType === selectedProjectType;

    return queryMatches && typeMatches;
  });

  return (
    <div className="max-w-6xl mx-auto space-y-8 relative">
      
      {/* Header and Back Link */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-slate-100 pb-6">
        <div className="flex items-center gap-4">
          <button
            onClick={onBack}
            className="p-2 hover:bg-slate-100 rounded-xl transition-colors text-slate-600 border border-slate-100"
            title="Go to main screen"
          >
            <ArrowLeft size={20} />
          </button>
          <div>
            <h1 className="text-3xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
              Workspace Dashboard
            </h1>
            <p className="text-slate-500 text-sm mt-0.5">Manage and edit your saved proposals and layout branding settings.</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        
        {/* Account Brand/Branding Sidebar Panel (span 4/12) */}
        <div className="lg:col-span-4 space-y-6">
          <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm">
            <div className="flex flex-col items-center text-center">
              <div className="w-16 h-16 bg-slate-100 rounded-2xl flex items-center justify-center text-slate-400 mb-4 border border-slate-100 shadow-inner">
                <User size={32} />
              </div>
              <h3 className="text-lg font-bold text-slate-900">{displayName || 'User profile'}</h3>
              <p className="text-xs text-slate-400 font-mono mt-0.5">{user.email}</p>
            </div>

            <div className="mt-5 pt-5 border-t border-slate-50 space-y-3">
              <div className="flex items-center justify-between p-3 bg-slate-50 rounded-xl border border-slate-100">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  <Shield size={14} className="text-brand-600" />
                  Subscription
                </div>
                <div className="flex items-center gap-2">
                  <span className={cn(
                    "px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider",
                    isProProfile(userProfile) ? "bg-emerald-100 text-emerald-800" : "bg-slate-200 text-slate-600"
                  )}>
                    {userProfile?.isTrialExpired ? 'Expired' : (userProfile?.role || 'Free')}
                  </span>
                  {/* Trial countdown */}
                  {userProfile && (userProfile.trialEndsAt || userProfile.proExpiresAt) && (
                    (() => {
                      const rem = getRemainingTrialDays(userProfile as any);
                      return (
                        <span className={cn('text-xs font-semibold', rem.color)}>
                          {rem.text}
                        </span>
                      );
                    })()
                  )}
                  {userProfile?.isTrialExpired && onUpgrade && (
                    <button
                      onClick={onUpgrade}
                      className="ml-2 px-3 py-1 text-xs font-bold rounded-lg bg-brand-600 text-white hover:bg-brand-700 transition-all"
                    >
                      Upgrade
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm space-y-5">
            <div>
              <h4 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                Company Branding
              </h4>
              <p className="text-xs text-slate-400 mt-1">Configure company presets applied automatically to future generations.</p>
            </div>

            <form onSubmit={handleUpdateProfile} className="space-y-4">
              <div>
                <label className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-1">Display Name</label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Your full name"
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:ring-2 focus:ring-brand-500 outline-none transition-all text-sm text-slate-800"
                />
              </div>

              <div>
                <label className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-1">Company Logo</label>
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 bg-slate-50 border border-slate-100 rounded-xl flex items-center justify-center overflow-hidden shrink-0 shadow-inner">
                    {logoUrl ? (
                      <img src={logoUrl} alt="Logo" className="w-full h-full object-contain" referrerPolicy="no-referrer" />
                    ) : (
                      <div className="w-4 h-4 bg-slate-200 rounded-full" />
                    )}
                  </div>
                  <input
                    type="text"
                    value={logoUrl}
                    onChange={(e) => setLogoUrl(e.target.value)}
                    placeholder="URL (https://...)"
                    className="flex-1 px-4 py-2.5 rounded-xl border border-slate-200 focus:ring-2 focus:ring-brand-500 outline-none transition-all text-sm text-slate-800 font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-1">Brand Accent Color</label>
                <div className="flex items-center gap-3">
                  <div 
                    className="w-11 h-11 rounded-xl border border-slate-200 cursor-pointer overflow-hidden relative shrink-0"
                    style={{ backgroundColor: brandColor }}
                  >
                    <input
                      type="color"
                      value={brandColor}
                      onChange={(e) => setBrandColor(e.target.value)}
                      className="absolute inset-0 opacity-0 w-full h-full cursor-pointer"
                    />
                  </div>
                  <input
                    type="text"
                    value={brandColor}
                    onChange={(e) => setBrandColor(e.target.value)}
                    placeholder="#4F46E5"
                    className="flex-1 px-4 py-2.5 rounded-xl border border-slate-200 focus:ring-2 focus:ring-brand-500 outline-none transition-all text-sm uppercase font-mono text-slate-800"
                  />
                </div>
              </div>

              {profileMessage && (
                <div className={cn(
                  "flex items-center gap-2 p-3 rounded-xl text-xs font-semibold animate-fade-in",
                  profileMessage.type === 'success' ? "bg-green-50 text-green-700 border border-green-100" : "bg-red-50 text-red-700 border border-red-100"
                )}>
                  {profileMessage.type === 'success' ? <CheckCircle2 size={15} /> : <AlertCircle size={15} />}
                  {profileMessage.text}
                </div>
              )}

              <button
                type="submit"
                disabled={isUpdating}
                className="w-full flex items-center justify-center gap-2 py-3 bg-slate-900 text-white rounded-xl text-sm font-bold hover:bg-slate-800 transition-all disabled:opacity-50 shadow-md shadow-slate-900/10"
              >
                <Save size={16} />
                {isUpdating ? 'Saving Settings...' : 'Save Settings'}
              </button>
            </form>
          </div>
        </div>

        {/* Proposals List Dashboard Area (span 8/12) */}
        <div className="lg:col-span-8 space-y-6">
          
          {/* Controls Bar */}
          <div className="bg-white p-4 rounded-3xl border border-slate-100 shadow-sm space-y-4">
            {/* Search Box inputs */}
            <div className="relative">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search proposals by client, company, content..."
                className="w-full pl-11 pr-4 py-3 bg-slate-50 border-0 rounded-2xl focus:bg-white focus:ring-2 focus:ring-brand-500 transition-all text-sm text-slate-800 placeholder-slate-400 outline-none font-medium"
              />
            </div>

            {/* Custom Filter Pills */}
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mr-2 flex items-center gap-1 select-none">
                <Filter size={12} /> Filter:
              </span>
              {categories.map((category) => (
                <button
                  key={category}
                  onClick={() => setSelectedProjectType(category)}
                  className={cn(
                    "px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all border border-transparent",
                    selectedProjectType === category
                      ? "bg-slate-900 text-white shadow-sm"
                      : "bg-slate-50 text-slate-600 hover:bg-slate-100 border-slate-100"
                  )}
                >
                  {category}
                </button>
              ))}
            </div>
          </div>

          {/* Core Proposal List Grid list */}
          {loadingProposals ? (
            <div className="bg-white border border-slate-100 rounded-3xl py-24 flex flex-col items-center justify-center">
              <div className="w-10 h-10 border-3 border-brand-200 border-t-brand-600 rounded-full animate-spin"></div>
              <p className="text-slate-400 text-sm mt-3 font-semibold">Retrieving proposals...</p>
            </div>
          ) : filteredProposals.length > 0 ? (
            <div className="space-y-4">
              {filteredProposals.map((proposal) => (
                <motion.div
                  key={proposal.id}
                  layoutId={`proposal-card-${proposal.id}`}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="bg-white p-5 rounded-3xl border border-slate-100 shadow-sm hover:shadow-md hover:border-slate-200/80 transition-all group/card flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4"
                >
                  {/* Clickable Info Area */}
                  <div 
                    className="flex-1 cursor-pointer space-y-1.5 w-full text-left"
                    onClick={() => handleOpenDrawer(proposal)}
                  >
                    <div className="flex items-center flex-wrap gap-2">
                      <h4 className="font-bold text-slate-900 group-hover/card:text-brand-600 transition-colors text-base">
                        {proposal.clientName}
                      </h4>
                      <span className="text-slate-300 hidden sm:inline">•</span>
                      <span className="px-2.5 py-0.5 rounded-lg bg-brand-50 text-brand-700 text-[11px] font-bold">
                        {proposal.projectType}
                      </span>
                    </div>

                    <p className="text-xs font-medium text-slate-400">
                      Company: <span className="text-slate-600">{proposal.clientCompany}</span>
                    </p>

                    <div className="flex items-center gap-4 pt-1.5 text-[10px] text-slate-400 uppercase tracking-widest font-bold">
                      <div className="flex items-center gap-1.5">
                        <Clock size={12} className="text-slate-300" />
                        {new Date(proposal.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <FileText size={12} className="text-slate-300" />
                        {Math.ceil(proposal.content.length / 100).toLocaleString()} chars
                      </div>
                    </div>
                  </div>

                  {/* Actions Tool Row */}
                  <div className="flex items-center gap-1.5 shrink-0 w-full sm:w-auto justify-end pt-3 sm:pt-0 border-t border-slate-50 sm:border-0">
                    <button
                      onClick={() => handleOpenDrawer(proposal)}
                      className="p-2 bg-slate-50 hover:bg-brand-50 text-slate-500 hover:text-brand-600 rounded-xl transition-all border border-slate-100"
                      title="Quick View panel"
                    >
                      <Eye size={16} />
                    </button>
                    
                    <button
                      onClick={() => handleQuickCopy(proposal)}
                      className="p-2 bg-slate-50 hover:bg-slate-100 text-slate-500 rounded-xl transition-all border border-slate-100"
                      title="Copy raw markdown text"
                    >
                      {copiedId === proposal.id ? (
                        <Check size={16} className="text-green-600" />
                      ) : (
                        <Copy size={16} />
                      )}
                    </button>

                    {/* Inline Delete Guard */}
                    {deleteConfirmId === proposal.id ? (
                      <div className="flex items-center gap-1 bg-red-50 p-1 border border-red-100 rounded-xl transition-all animate-scale-in">
                        <button
                          onClick={() => handleDeleteProposal(proposal.id)}
                          className="px-2.5 py-1 text-[10px] font-bold text-red-700 uppercase bg-white hover:bg-red-100 rounded-lg transition-all"
                        >
                          Confirm
                        </button>
                        <button
                          onClick={() => setDeleteConfirmId(null)}
                          className="p-1 hover:bg-white text-slate-400 rounded-lg"
                        >
                          <X size={14} />
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => setDeleteConfirmId(proposal.id)}
                        className="p-2 bg-slate-50 hover:bg-rose-50 text-slate-400 hover:text-rose-600 rounded-xl transition-all border border-slate-100"
                        title="Delete proposal"
                      >
                        <Trash2 size={16} />
                      </button>
                    )}
                  </div>
                </motion.div>
              ))}
            </div>
          ) : (
            <div className="bg-white rounded-3xl border border-dashed border-slate-200 py-16 px-12 text-center shadow-inner">
              <div className="w-14 h-14 bg-slate-50 rounded-2xl flex items-center justify-center text-slate-300 mx-auto mb-4 border border-slate-100">
                <FileText size={28} />
              </div>
              <h3 className="text-base font-bold text-slate-900">No proposals matching filters</h3>
              <p className="text-slate-500 text-xs max-w-sm mx-auto mt-1 mb-5">
                Try widening your search terms or generate a fresh proposal inside the workspace.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* QUICK VIEW DRAWER WORKSPACE OVERLAY SHEET */}
      <AnimatePresence>
        {selectedProposal && (
          <div className="fixed inset-0 z-[100] overflow-hidden flex justify-end">
            
            {/* Backdrop filter cover */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={handleCloseDrawer}
              className="absolute inset-0 bg-slate-950/40 backdrop-blur-sm"
            />

            {/* Panel Slide Drawer contents */}
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 220 }}
              className="relative w-full md:max-w-2xl bg-white h-full shadow-2xl flex flex-col border-l border-slate-100"
            >
              
              {/* Drawer Top Header banner */}
              <div className="p-6 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-slate-900 flex items-center justify-center text-white font-bold text-lg shadow-md shadow-slate-900/10">
                    P
                  </div>
                  <div>
                    <span className="text-[10px] font-extrabold text-brand-600 uppercase tracking-widest block">
                      {isDrawerEditing ? 'Editing proposal' : 'Proposal Quick View'}
                    </span>
                    <h3 className="font-bold text-slate-900 text-lg leading-tight truncate max-w-sm">
                      {isDrawerEditing ? 'Edit Details' : selectedProposal.clientName}
                    </h3>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={handleCloseDrawer}
                    className="p-2 hover:bg-slate-100 text-slate-400 hover:text-slate-700 rounded-xl transition-colors border border-transparent hover:border-slate-100"
                  >
                    <X size={20} />
                  </button>
                </div>
              </div>

              {/* Status Message Display bar */}
              {drawerMsg && (
                <div className={cn(
                  "px-6 py-3 border-b flex items-center gap-2 text-xs font-semibold animate-fade-in",
                  drawerMsg.type === 'success' ? "bg-green-50 border-green-100 text-green-700" : "bg-red-50 border-red-100 text-red-700"
                )}>
                  {drawerMsg.type === 'success' ? <CheckCircle2 size={14} /> : <AlertCircle size={14} />}
                  {drawerMsg.text}
                </div>
              )}

              {/* Scrollable Document Area container */}
              <div className="flex-1 overflow-y-auto p-6 md:p-8 space-y-6">
                
                {isDrawerEditing ? (
                  // EDIT MODE FORM WORKSPACE
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-1.5">
                          Client Name
                        </label>
                        <input
                          type="text"
                          value={editClientName}
                          onChange={(e) => setEditClientName(e.target.value)}
                          className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:ring-2 focus:ring-brand-500 text-sm font-medium outline-none text-slate-800"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-1.5">
                          Client Company
                        </label>
                        <input
                          type="text"
                          value={editClientCompany}
                          onChange={(e) => setEditClientCompany(e.target.value)}
                          className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:ring-2 focus:ring-brand-500 text-sm font-medium outline-none text-slate-800"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-1.5">
                        Project Type / Category
                      </label>
                      <input
                        type="text"
                        value={editProjectType}
                        onChange={(e) => setEditProjectType(e.target.value)}
                        className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:ring-2 focus:ring-brand-500 text-sm font-medium outline-none text-slate-800"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-extrabold text-slate-400 uppercase tracking-widest mb-1.5">
                        Proposal Markdown Body
                      </label>
                      <textarea
                        value={editContent}
                        onChange={(e) => setEditContent(e.target.value)}
                        rows={14}
                        className="w-full p-4 font-mono text-xs border border-slate-200 rounded-2xl focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none resize-y text-slate-800 bg-slate-50/30"
                      />
                    </div>
                  </div>
                ) : (
                  // VIEW MODE DOCUMENT PREVIEW
                  <div className="space-y-6">
                    
                    {/* General Metadata Card */}
                    <div className="bg-slate-50 rounded-2xl p-4 border border-slate-100 flex flex-wrap justify-between items-center gap-3">
                      <div className="space-y-1">
                        <span className="text-[9px] font-extrabold text-slate-400 uppercase tracking-widest block">Client Presets</span>
                        <p className="text-sm font-bold text-slate-800">
                          {selectedProposal.clientName} ({selectedProposal.clientCompany})
                        </p>
                      </div>
                      <div className="text-right sm:text-left">
                        <span className="text-[9px] font-extrabold text-slate-400 uppercase tracking-widest block">Created on</span>
                        <p className="text-xs font-semibold text-slate-650">
                          {new Date(selectedProposal.createdAt).toLocaleDateString(undefined, { dateStyle: 'medium' })}
                        </p>
                      </div>
                    </div>

                    {/* Dynamic styled wrapper for Markdown container */}
                    <div 
                      ref={drawerPreviewRef} 
                      className="p-8 border border-slate-100 rounded-3xl bg-white shadow-sm markdown-body"
                    >
                      <Markdown>{editContent}</Markdown>
                    </div>
                  </div>
                )}
              </div>

              {/* Drawer Sticky Bottom Actions Bar */}
              <div className="p-4 border-t border-slate-100 bg-slate-50/50 flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3">
                <div className="flex gap-2.5">
                  {isDrawerEditing ? (
                    <>
                      <button
                        onClick={() => setIsDrawerEditing(false)}
                        className="px-4 py-2.5 text-xs font-bold text-slate-600 bg-white hover:bg-slate-100 border border-slate-200 rounded-xl transition-all"
                      >
                        Cancel
                      </button>
                      <button
                        onClick={handleSaveDrawerContent}
                        className="px-4 py-2.5 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-xl flex items-center gap-1.5 shadow-sm transition-all"
                      >
                        <Save size={14} />
                        Save Changes
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        onClick={() => setIsDrawerEditing(true)}
                        className="px-4 py-2.5 text-xs font-bold text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 rounded-xl flex items-center gap-1.5 transition-all"
                      >
                        <Edit2 size={13} />
                        Edit Past Work
                      </button>
                      
                      <button
                        onClick={() => onViewProposal(selectedProposal.content)}
                        className="px-4 py-2.5 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-xl flex items-center gap-1.5 transition-all shadow-sm"
                      >
                        Open Full View
                        <ExternalLink size={13} />
                      </button>
                    </>
                  )}
                </div>

                {!isDrawerEditing && (
                  <div className="flex items-center gap-2 border-t border-slate-200 sm:border-0 pt-3 sm:pt-0 justify-between sm:justify-end">
                    <button
                      onClick={() => handleQuickCopy(selectedProposal)}
                      className="p-2.5 bg-white hover:bg-slate-100 text-slate-600 rounded-xl transition-all border border-slate-250 hover:border-slate-300"
                      title="Copy text content"
                    >
                      {copiedId === selectedProposal.id ? (
                        <span className="flex items-center gap-1 text-[11px] font-bold text-green-700">
                          <Check size={14} /> Copied!
                        </span>
                      ) : (
                        <span className="flex items-center gap-1 text-[11px] font-bold">
                          <Copy size={13} /> Copy MD
                        </span>
                      )}
                    </button>

                    <button
                      onClick={handleDrawerExportPDF}
                      disabled={pdfLoading}
                      className="p-2.5 bg-white hover:bg-slate-100 text-slate-600 rounded-xl transition-all border border-slate-250 hover:border-slate-300 disabled:opacity-50 inline-flex items-center gap-1"
                      title="Generate local PDF copy"
                    >
                      {pdfLoading ? (
                        <div className="w-3.5 h-3.5 border-2 border-slate-400 border-t-slate-800 rounded-full animate-spin" />
                      ) : (
                        <Download size={13} />
                      )}
                      <span className="text-[11px] font-bold">PDF</span>
                    </button>

                    {/* Sticky trash delete confirmation wrapper */}
                    {deleteConfirmId === `drawer-${selectedProposal.id}` ? (
                      <div className="flex items-center gap-1 bg-red-50 p-1 border border-red-100 rounded-xl animate-scale-in">
                        <button
                          onClick={() => handleDeleteProposal(selectedProposal.id, true)}
                          className="px-2.5 py-1.5 text-[10px] font-extrabold text-white bg-red-600 hover:bg-red-700 rounded-lg transition-all"
                        >
                          Confirm
                        </button>
                        <button
                          onClick={() => setDeleteConfirmId(null)}
                          className="p-1 hover:bg-white text-slate-400 rounded-lg"
                        >
                          <X size={14} />
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => setDeleteConfirmId(`drawer-${selectedProposal.id}`)}
                        className="p-2.5 bg-rose-50 hover:bg-rose-100 text-rose-600 rounded-xl transition-all border border-rose-100"
                        title="Delete document"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                )}
              </div>

            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
}
