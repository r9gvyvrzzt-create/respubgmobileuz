import { Loader2, ShieldCheck } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';

interface LoadingOverlayProps {
  visible: boolean;
  title?: string;
  subtitle?: string;
}

export function LoadingOverlay({
  visible,
  title = 'Processing Request',
  subtitle = 'Validating details and saving securely...',
}: LoadingOverlayProps) {
  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          role="status"
          aria-live="assertive"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 px-4 backdrop-blur-sm"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="w-full max-w-sm rounded-lg border border-amber-500/30 bg-[#12141A] p-7 text-center shadow-2xl"
          >
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-lg border border-amber-500/25 bg-amber-500/10">
              <Loader2 className="h-6 w-6 animate-spin text-amber-400" />
            </div>
            <p className="mt-4 font-display text-xl font-bold tracking-wide text-zinc-100">
              {title}
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
              {subtitle}
            </p>
            <div className="mt-4 flex items-center justify-center gap-1.5 text-[11px] text-zinc-500">
              <ShieldCheck className="h-3.5 w-3.5 text-amber-400" />
              <span>Zero-Credential Protected Submission</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
