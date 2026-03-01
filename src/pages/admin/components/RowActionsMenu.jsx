import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  MoreVertical,
  BadgeDollarSign,
  Eye,
  Ban,
  CheckCircle,
  Key,
  Trash2,
} from 'lucide-react';

function MenuItem({ icon: Icon, label, danger = false, onClick }) {
  return (
    <button
      type="button"
      className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-left transition-colors
        ${danger ? 'text-red-300 hover:bg-red-500/15' : 'text-slate-200 hover:bg-white/10'}`}
      onClick={onClick}
    >
      {Icon ? <Icon size={16} className={danger ? 'text-red-300' : 'text-slate-300'} /> : null}
      <span className="flex-1">{label}</span>
    </button>
  );
}

export default function RowActionsMenu({
  user,
  isDisabled,
  onSetPlan,
  onViewAsUser,
  onEnable,
  onDisable,
  onResetPassword,
  onDelete,
}) {
  const triggerRef = useRef(null);
  const menuRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ top: 0, left: 0, width: 240 });

  const close = () => setOpen(false);

  const updatePosition = () => {
    const el = triggerRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    // Prefer opening downward; if near bottom, open upward
    const width = 260;
    const margin = 8;
    const viewportH = window.innerHeight || 0;
    const desiredTop = r.bottom + margin;
    const openUp = desiredTop + 240 > viewportH;
    const top = openUp ? r.top - margin : desiredTop;
    const left = Math.min(Math.max(margin, r.right - width), (window.innerWidth || 0) - width - margin);

    setPos({
      top: openUp ? top : desiredTop,
      left,
      width,
      openUp,
      anchorTop: r.top,
    });
  };

  useEffect(() => {
    if (!open) return;

    updatePosition();

    const onKeyDown = (e) => {
      if (e.key === 'Escape') close();
    };
    const onDocMouseDown = (e) => {
      const t = e.target;
      if (menuRef.current && menuRef.current.contains(t)) return;
      if (triggerRef.current && triggerRef.current.contains(t)) return;
      close();
    };
    const onScroll = () => close();
    const onResize = () => close();

    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onDocMouseDown);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onResize);

    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onDocMouseDown);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onResize);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const menu = useMemo(() => {
    if (!open) return null;

    const style = {
      position: 'fixed',
      left: `${pos.left}px`,
      top: `${pos.top}px`,
      width: `${pos.width}px`,
      zIndex: 200,
      transform: pos.openUp ? 'translateY(-100%)' : undefined,
    };

    return createPortal(
      <div style={style}>
        <div
          ref={menuRef}
          className="glass rounded-xl border border-white/10 shadow-2xl p-2"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="px-2 py-1.5 text-xs text-slate-400">Plan</div>
          <MenuItem
            icon={BadgeDollarSign}
            label="Set plan: Free"
            onClick={() => {
              onSetPlan?.('free');
              close();
            }}
          />
          <MenuItem
            icon={BadgeDollarSign}
            label="Set plan: Pro"
            onClick={() => {
              onSetPlan?.('pro');
              close();
            }}
          />

          <div className="my-2 border-t border-white/10" />
          <div className="px-2 py-1.5 text-xs text-slate-400">Actions</div>

          <MenuItem
            icon={Eye}
            label="View as user"
            onClick={() => {
              onViewAsUser?.();
              close();
            }}
          />

          {isDisabled ? (
            <MenuItem
              icon={CheckCircle}
              label="Enable"
              onClick={() => {
                onEnable?.();
                close();
              }}
            />
          ) : (
            <MenuItem
              icon={Ban}
              label="Disable"
              onClick={() => {
                onDisable?.();
                close();
              }}
            />
          )}

          <MenuItem
            icon={Key}
            label="Reset password"
            onClick={() => {
              onResetPassword?.();
              close();
            }}
          />

          <div className="my-2 border-t border-white/10" />
          <MenuItem
            icon={Trash2}
            label="Delete"
            danger
            onClick={() => {
              onDelete?.();
              close();
            }}
          />
        </div>
      </div>,
      document.body,
    );
  }, [open, pos.left, pos.top, pos.width, pos.openUp, isDisabled, onSetPlan, onViewAsUser, onEnable, onDisable, onResetPassword, onDelete]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="inline-flex items-center justify-center w-9 h-9 rounded-lg hover:bg-white/10 text-slate-300 hover:text-white transition-colors"
        aria-label="Open actions menu"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
      >
        <MoreVertical size={18} />
      </button>
      {menu}
    </>
  );
}

