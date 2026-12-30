"use client";

import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import { CheckCircleIcon, WarningCircleIcon, XIcon } from "@phosphor-icons/react/dist/ssr";
import { Toast as RToast } from "radix-ui";
import { Button, IconButton } from "./button";

type Message = { title: string; description?: string; error?: boolean; action?: { label: string; onClick: () => void } };
const Ctx = createContext<(m: Message) => void>(() => {});
export const useToast = () => useContext(Ctx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [list, setList] = useState<(Message & { id: number })[]>([]);
  const next = useRef(0);
  const show = useCallback((m: Message) => setList((l) => [...l.slice(-2), { ...m, id: next.current++ }]), []);
  return (
    <Ctx.Provider value={show}>
      <RToast.Provider swipeDirection="right">
        {children}
        {list.map(({ id, ...m }) => (
          <RToast.Root
            key={id}
            type={m.error ? "foreground" : "background"}
            onOpenChange={(open) => { if (!open) setList((l) => l.filter((t) => t.id !== id)); }}
            className="flex animate-rise-in items-center gap-3 rounded-card border border-line bg-overlay py-2 pl-4 pr-2 shadow-overlay"
          >
            {m.error
              ? <WarningCircleIcon aria-hidden className="size-icon shrink-0 text-danger" />
              : <CheckCircleIcon aria-hidden className="size-icon shrink-0 text-teal" />}
            <div className="grow">
              <RToast.Title className="text-ui-sm font-medium">{m.title}</RToast.Title>
              {m.description && <RToast.Description className="text-ui-xs text-muted">{m.description}</RToast.Description>}
            </div>
            {m.action && (
              <RToast.Action asChild altText={m.action.label}>
                <Button size="sm" look="quiet" onClick={m.action.onClick}>{m.action.label}</Button>
              </RToast.Action>
            )}
            <RToast.Close asChild><IconButton label="Dismiss"><XIcon /></IconButton></RToast.Close>
          </RToast.Root>
        ))}
        <RToast.Viewport className="fixed bottom-4 right-4 z-50 grid w-aside max-w-full gap-2 outline-none max-md:inset-x-4 max-md:w-auto" />
      </RToast.Provider>
    </Ctx.Provider>
  );
}
