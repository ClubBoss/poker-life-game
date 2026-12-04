import { BookOpen } from 'lucide-react';
import { FIELD_NOTES_GUIDE } from '../../../content/catalogs/gameCatalog';
import { BottomSheet } from '../BottomSheet';

/**
 * Optional, free plain-language Field Notes sheet (G04-A3).
 * Explicitly grants $0 and 0 character XP — pure player orientation while Alex is busy.
 */
export function FieldNotesSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Smalltown Field Notes"
      subtitle="Free player guide · $0 · 0 XP (separate from Study)"
    >
      <div className="flex flex-col gap-2.5">
        {FIELD_NOTES_GUIDE.map((note) => (
          <article
            key={note.id}
            className="rounded-xl bg-[#13111B] border border-[#FFE8C8]/10 px-3.5 py-3 flex flex-col gap-1.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#F5EFE6]">
                <BookOpen className="w-3.5 h-3.5 text-[#E8A449] shrink-0" aria-hidden="true" />
                <span>{note.title}</span>
              </span>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#E8A449] shrink-0">
                {note.tag}
              </span>
            </div>
            <p className="text-xs text-[#C6BCB0] leading-relaxed">{note.summary}</p>
            <p className="text-[11px] text-[#62BF94] leading-snug">{note.takeaway}</p>
          </article>
        ))}
      </div>
    </BottomSheet>
  );
}
