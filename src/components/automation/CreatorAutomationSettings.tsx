import { useRef, useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import { isMonitoringOnlyCreator, type AutomationClient } from "@/api/automation";
import { isBudgetCapClientId } from "@/api/automationBudget";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { AutoBudgetStatusPanel } from "./AutoBudgetStatusPanel";
import { CreatorAccountCeiling } from "./CreatorAccountCeiling";

type SettingsProps = { client: AutomationClient; userId: number; onChanged?: () => void };
const accountName = (client: AutomationClient) => client.tiktokUsername ? `@${client.tiktokUsername}` : client.displayName;

/** Account-level controls read their own fresh scoped evidence; no campaign Edit screen is required. */
export function CreatorAutomationSettingsBody({client,userId,onChanged}:SettingsProps) {
  if (isMonitoringOnlyCreator(client) || !isBudgetCapClientId(client.clientId)) return null;
  return <div className="space-y-4">
    <CreatorAccountCeiling clientId={client.clientId} userId={userId} displayName={accountName(client)} variant="settings" onChanged={onChanged} />
    <AutoBudgetStatusPanel clientId={client.clientId} userId={userId} campaignId={null} variant="panel" resolveCampaignFromStatus onChanged={onChanged} />
    <p className="text-xs leading-relaxed text-muted-foreground">การเปิดหน้านี้ไม่เปลี่ยนเพดานหรือเปิด Auto · เพดานใหม่ต้องบันทึกและยืนยันก่อนนำไปใช้ · Auto ต้องตรวจเงื่อนไขและยืนยันแยกต่างหาก</p>
  </div>;
}

/** The primary-row entry point stays available even when the overview has no current campaign. */
export function CreatorAutomationSettingsButton({client,userId,onChanged}:SettingsProps) {
  const [open,setOpen]=useState(false);
  const trigger=useRef<HTMLButtonElement>(null);
  if (isMonitoringOnlyCreator(client) || !isBudgetCapClientId(client.clientId)) return null;
  return <Dialog open={open} onOpenChange={setOpen}>
    <Button ref={trigger} type="button" variant="outline" size="sm" className="h-7 shrink-0 gap-1 px-2 text-[10px] sm:h-8 sm:text-[11px]"
      data-creator-automation-settings={client.clientId}
      aria-label={`Auto / เพดาน · ${accountName(client)}`} aria-haspopup="dialog" aria-expanded={open}
      onClick={event=>{event.stopPropagation();setOpen(true);}}>
      <SlidersHorizontal className="size-3" aria-hidden />Auto / เพดาน
    </Button>
    {open && <DialogContent className="inset-x-0 bottom-0 top-auto flex max-h-[calc(100dvh-1rem)] max-w-none translate-x-0 translate-y-0 flex-col rounded-b-none rounded-t-xl p-0 [&>button]:grid [&>button]:size-10 [&>button]:place-items-center sm:left-1/2 sm:right-auto sm:top-1/2 sm:bottom-auto sm:w-[calc(100%-2rem)] sm:max-w-2xl sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-xl"
      onCloseAutoFocus={event=>{if(trigger.current?.isConnected){event.preventDefault();trigger.current.focus({preventScroll:true});}}}>
      <header className="shrink-0 border-b px-4 py-3 pr-16 sm:px-5 sm:pr-16">
        <DialogTitle className="break-words text-lg font-semibold">Auto / เพดาน · {accountName(client)}</DialogTitle>
        <DialogDescription className="mt-1 text-xs text-muted-foreground">ตั้งเพดานรายวันและจัดการ Auto ของบัญชีนี้ · ใช้ข้อมูลล่าสุดจากระบบ</DialogDescription>
        <p className="mt-1 break-all text-[10px] text-muted-foreground">Ad Account ID: {client.advertiserId} · TikTok ID: {client.tiktokAccountId}</p>
      </header>
      <div className="min-h-0 overflow-y-auto overscroll-contain bg-muted/25 p-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-4">
        <CreatorAutomationSettingsBody client={client} userId={userId} onChanged={onChanged} />
      </div>
    </DialogContent>}
  </Dialog>;
}
