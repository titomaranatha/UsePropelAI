export interface ProposalData {
  clientName: string;
  clientCompany: string;
  projectType: string;
  projectDescription: string;
  timeline: string;
  budgetRange: string;
  deliverables: string;
  tone: 'Formal' | 'Friendly' | 'Premium';
  creatorEmail?: string;
  creatorContact?: string;
}

export interface GeneratedProposal {
  id: string;
  title: string;
  content: string;
  createdAt: number;
}

export interface UserProfile {
  uid?: string;
  email?: string | null;
  role?: string;
  displayName?: string;
  logoUrl?: string;
  brandColor?: string;
  createdAt?: string;
  trialEndsAt?: string | number | null;
  proExpiresAt?: string | number | null;
  isTrialExpired?: boolean;
}
