"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function JoinByCode({ compact = false }: { compact?: boolean }) {
  const router = useRouter();
  const [code, setCode] = useState("");

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const clean = code.trim().replace(/\s+/g, "").toLowerCase();
    if (!clean) return;
    router.push(`/m/${clean}`);
  }

  return (
    <form onSubmit={submit} className="flex flex-1 items-center gap-2">
      <Input
        value={code}
        onChange={(e) => setCode(e.target.value)}
        placeholder="Enter meeting code"
        aria-label="Meeting code"
        className={compact ? "h-9" : "h-12"}
      />
      <Button type="submit" variant="secondary" size={compact ? "sm" : "lg"}>
        Join
      </Button>
    </form>
  );
}
