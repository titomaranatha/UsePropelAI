import React, { useRef, useState, useEffect } from 'react';
import Markdown from 'react-markdown';
import { motion } from 'motion/react';
import { Copy, Download, Check, FileText, ArrowLeft, Pencil, Cloud, ExternalLink } from 'lucide-react';
import { jsPDF } from 'jspdf';
import html2canvas from 'html2canvas';
import { cn, isProProfile } from '../lib/utils';
import { createGoogleDoc, createDriveFile } from '../services/googleWorkspace';
import { getGoogleAccessToken, setGoogleAccessToken } from '../lib/googleToken';
import { signInWithPopup, GoogleAuthProvider } from 'firebase/auth';
import { auth } from '../firebase';

interface ProposalPreviewProps {
  content: string;
  onBack: () => void;
  userProfile?: { role: string, displayName?: string, logoUrl?: string, brandColor?: string } | null;
  proposalLogo?: string;
  onContentEdit?: (newContent: string) => void;
  onUpgrade?: () => void;
}

export default function ProposalPreview({ 
  content, 
  onBack, 
  userProfile, 
  proposalLogo,
  onContentEdit,
  onUpgrade
}: ProposalPreviewProps) {
  const [copied, setCopied] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editVal, setEditVal] = useState(content);
  const [exportStatus, setExportStatus] = useState<{
    type: 'idle' | 'loading' | 'success' | 'error';
    message: string;
    url?: string;
  }>({ type: 'idle', message: '' });

  const previewRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setEditVal(content);
  }, [content]);

  const handleCopy = () => {
    navigator.clipboard.writeText(content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSave = () => {
    if (onContentEdit) {
      onContentEdit(editVal);
    }
    setIsEditing(false);
  };

  const handleCancel = () => {
    setEditVal(content);
    setIsEditing(false);
  };

  const handleExportDocs = async () => {
    setExportStatus({ type: 'loading', message: 'Connecting to Google Docs...' });
    try {
      let token = getGoogleAccessToken();
      if (!token) {
        const provider = new GoogleAuthProvider();
        provider.addScope('https://www.googleapis.com/auth/documents');
        provider.addScope('https://www.googleapis.com/auth/drive.file');
        const result = await signInWithPopup(auth, provider);
        const credential = GoogleAuthProvider.credentialFromResult(result);
        if (credential?.accessToken) {
          token = credential.accessToken;
          setGoogleAccessToken(token);
        }
      }

      if (!token) {
        throw new Error('Access to Google account was not authorized.');
      }

      setExportStatus({ type: 'loading', message: 'Creating Document...' });
      const res = await createGoogleDoc('Project Proposal', editVal, token);
      if (res.success && res.url) {
        setExportStatus({
          type: 'success',
          message: 'Proposal successfully exported to Google Docs!',
          url: res.url
        });
      } else {
        throw new Error(res.error || 'Failed to create Document.');
      }
    } catch (err: any) {
      setExportStatus({
        type: 'error',
        message: err.message || 'Failed to export to Google Docs.'
      });
    }
  };

  const handleExportDrive = async () => {
    setExportStatus({ type: 'loading', message: 'Connecting to Google Drive...' });
    try {
      let token = getGoogleAccessToken();
      if (!token) {
        const provider = new GoogleAuthProvider();
        provider.addScope('https://www.googleapis.com/auth/documents');
        provider.addScope('https://www.googleapis.com/auth/drive.file');
        const result = await signInWithPopup(auth, provider);
        const credential = GoogleAuthProvider.credentialFromResult(result);
        if (credential?.accessToken) {
          token = credential.accessToken;
          setGoogleAccessToken(token);
        }
      }

      if (!token) {
        throw new Error('Access to Google account was not authorized.');
      }

      setExportStatus({ type: 'loading', message: 'Uploading file contents...' });
      const res = await createDriveFile('Project_Proposal.md', editVal, token);
      if (res.success && res.url) {
        setExportStatus({
          type: 'success',
          message: 'Markdown file successfully saved to Google Drive!',
          url: res.url
        });
      } else {
        throw new Error(res.error || 'Failed to sync with Google Drive.');
      }
    } catch (err: any) {
      setExportStatus({
        type: 'error',
        message: err.message || 'Failed to upload to Google Drive.'
      });
    }
  };

  const handleDownloadPDF = async () => {
    if (!previewRef.current) return;
    setIsExporting(true);
    
    try {
      const canvas = await html2canvas(previewRef.current, {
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
      pdf.save('proposal.pdf');
    } catch (err) {
      console.error('PDF export failed:', err);
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto">
      {/* Top action header toolbar */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
        <button
          onClick={onBack}
          className="flex items-center gap-2 text-slate-600 hover:text-slate-900 font-medium transition-colors"
        >
          <ArrowLeft size={20} />
          Back to Form
        </button>

        <div className="flex flex-wrap gap-3 w-full sm:w-auto">
          {isEditing ? (
            <>
              <button
                onClick={handleCancel}
                className="flex items-center gap-2 px-4 py-2 bg-slate-100 text-slate-700 rounded-xl font-medium hover:bg-slate-200 transition-all border border-slate-200"
              >
                Cancel
              </button>
              <button
                onClick={handleSave}
                className="flex items-center gap-2 px-4 py-2 bg-emerald-600 text-white rounded-xl font-medium hover:bg-emerald-700 transition-all shadow-sm"
              >
                <Check size={18} />
                Save Changes
              </button>
            </>
          ) : (
            <>
              <button
                onClick={() => setIsEditing(true)}
                className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 py-2 bg-white border border-slate-200 rounded-xl font-medium text-slate-700 hover:bg-slate-50 transition-all"
              >
                <Pencil size={18} className="text-slate-500" />
                Edit Text
              </button>
              <button
                onClick={handleCopy}
                className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 py-2 bg-white border border-slate-200 rounded-xl font-medium text-slate-700 hover:bg-slate-50 transition-all"
              >
                {copied ? <Check size={18} className="text-green-600" /> : <Copy size={18} />}
                {copied ? 'Copied!' : 'Copy Text'}
              </button>
              <button
                onClick={handleDownloadPDF}
                disabled={isExporting}
                className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 py-2 bg-slate-900 text-white rounded-xl font-medium hover:bg-slate-800 transition-all disabled:opacity-50"
              >
                {isExporting ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <Download size={18} />}
                {isExporting ? 'Exporting...' : 'Download PDF'}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Google Workspace Integrations Row */}
      <div className="bg-gradient-to-r from-slate-50 to-slate-100 rounded-2xl p-6 border border-slate-200/60 mb-6 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h3 className="font-bold text-slate-850 flex items-center gap-2">
            <svg viewBox="0 0 24 24" width="20" height="20" className="inline-block">
              <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
              <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
              <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" fill="#FBBC05" />
              <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" fill="#EA4335" />
            </svg>
            Google Workspace Saving
          </h3>
          <p className="text-sm text-slate-500 mt-1">Export your proposal directly to a Google Doc or as markdown in Google Drive.</p>
        </div>

        <div className="flex gap-3 w-full md:w-auto">
          <button
                onClick={isProProfile(userProfile) ? handleExportDocs : onUpgrade}
            disabled={exportStatus.type === 'loading'}
            className={cn(
              "flex-1 md:flex-none flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl font-semibold text-sm transition-all shadow-sm",
                  isProProfile(userProfile)
                    ? "bg-white border border-blue-200 text-blue-700 hover:bg-blue-50"
                    : "bg-white border border-slate-200 text-slate-400 hover:border-brand-200 hover:text-brand-600"
            )}
          >
            <FileText size={16} className={isProProfile(userProfile) ? "text-blue-600" : "text-slate-400"} />
            Save to Google Docs
            {!isProProfile(userProfile) && <span className="text-[9px] bg-brand-100 text-brand-700 px-1.5 py-0.5 rounded font-bold uppercase ml-1">Pro</span>}
          </button>

          <button
            onClick={isProProfile(userProfile) ? handleExportDrive : onUpgrade}
            disabled={exportStatus.type === 'loading'}
            className={cn(
              "flex-1 md:flex-none flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl font-semibold text-sm transition-all shadow-sm",
              isProProfile(userProfile)
                ? "bg-white border border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                : "bg-white border border-slate-200 text-slate-400 hover:border-brand-200 hover:text-brand-600"
            )}
          >
            <Cloud size={16} className={isProProfile(userProfile) ? "text-emerald-600" : "text-slate-400"} />
            Save to Google Drive
            {!isProProfile(userProfile) && <span className="text-[9px] bg-brand-100 text-brand-700 px-1.5 py-0.5 rounded font-bold uppercase ml-1">Pro</span>}
          </button>
        </div>
      </div>

      {/* Export Status Display message */}
      {exportStatus.type !== 'idle' && (
        <div className={cn(
          "mb-6 p-4 rounded-xl border flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 animate-fade-in",
          exportStatus.type === 'loading' && "bg-blue-50 border-blue-100 text-blue-800",
          exportStatus.type === 'success' && "bg-emerald-50 border-emerald-100 text-emerald-800",
          exportStatus.type === 'error' && "bg-rose-50 border-rose-100 text-rose-800"
        )}>
          <div className="flex items-center gap-3">
            {exportStatus.type === 'loading' && (
              <div className="w-5 h-5 border-2 border-blue-400 border-t-blue-700 rounded-full animate-spin" />
            )}
            {exportStatus.type === 'success' && (
              <div className="w-5 h-5 rounded-full bg-emerald-500 flex items-center justify-center text-white text-xs">✓</div>
            )}
            {exportStatus.type === 'error' && (
              <div className="w-5 h-5 rounded-full bg-rose-500 flex items-center justify-center text-white text-xs font-bold leading-none">!</div>
            )}
            <span className="text-sm font-medium">{exportStatus.message}</span>
          </div>

          {exportStatus.url && (
            <a
              href={exportStatus.url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1.5 px-3.5 py-1.5 bg-white border border-emerald-200 hover:bg-emerald-50 text-emerald-700 rounded-lg text-xs font-bold transition-all shadow-sm"
            >
              Open File <ExternalLink size={12} />
            </a>
          )}
        </div>
      )}

      {/* Main Proposal Display (Supports inline styling and editing) */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-white rounded-2xl shadow-2xl border border-slate-100 overflow-hidden"
      >
        <div 
          className="p-8 text-white flex justify-between items-center"
          style={{ backgroundColor: isProProfile(userProfile) ? (userProfile?.brandColor || '#0f172a') : '#0f172a' }}
        >
          <div className="flex items-center gap-3">
            {(proposalLogo || (isProProfile(userProfile) && userProfile?.logoUrl)) ? (
              <div className="w-12 h-12 bg-white rounded-lg flex items-center justify-center p-1.5 shadow-sm">
                <img src={proposalLogo || userProfile?.logoUrl} alt="Logo" className="w-full h-full object-contain" referrerPolicy="no-referrer" />
              </div>
            ) : (
              <div className="w-10 h-10 bg-brand-600 rounded-lg flex items-center justify-center">
                <FileText size={24} />
              </div>
            )}
            <div>
              <h1 className="text-xl font-bold">Project Proposal</h1>
              <p className="text-slate-400 text-xs uppercase tracking-widest">
                {isProProfile(userProfile) ? userProfile?.displayName : 'Generated by PropelAI'}
              </p>
            </div>
          </div>
          <div className="text-right hidden sm:block">
            <p className="text-sm text-slate-300 font-medium">{new Date().toLocaleDateString()}</p>
          </div>
        </div>

        <div ref={previewRef} className="p-12 sm:p-16">
          {isEditing ? (
            <div className="space-y-4">
              <textarea
                value={editVal}
                onChange={(e) => setEditVal(e.target.value)}
                rows={20}
                className="w-full p-4 font-mono text-sm text-slate-850 border border-slate-200 rounded-xl focus:ring-2 focus:ring-brand-500 outline-none resize-y transition-all"
                placeholder="Edit proposal markdown here..."
              />
              <div className="flex gap-2 justify-end">
                <button
                  onClick={handleCancel}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium rounded-lg text-sm transition-colors border border-slate-200"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSave}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-medium rounded-lg text-sm transition-colors"
                >
                  Save Changes
                </button>
              </div>
            </div>
          ) : (
            <div className="markdown-body">
              <Markdown>{editVal}</Markdown>
            </div>
          )}
        </div>

        <div className="bg-slate-50 p-6 border-t border-slate-100 text-center">
          {!isProProfile(userProfile) && (
            <p className="text-slate-400 text-xs mb-1">
              Generated with PropelAI
            </p>
          )}
          <p className="text-slate-400 text-[10px]">
            Final terms and conditions should be reviewed by a legal professional.
          </p>
        </div>
      </motion.div>
    </div>
  );
}
