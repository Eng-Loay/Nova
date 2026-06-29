import type { Metadata } from 'next';
import './ai-call.css';

export const metadata: Metadata = {
  title: 'Nova — مساعدك الصوتي',
};

export default function AiCallLayout({ children }: { children: React.ReactNode }) {
  return children;
}
