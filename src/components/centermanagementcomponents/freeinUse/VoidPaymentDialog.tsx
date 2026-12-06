"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Ban, AlertTriangle, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { voidPayment } from "@/freelib/dexie/softDelete";
import { toast } from "sonner";

interface VoidPaymentDialogProps {
  receiptId: string;
  receiptNumber?: string;
  amount?: number;
  onVoided?: () => void;
  trigger?: React.ReactNode;
}

export function VoidPaymentDialog({
  receiptId,
  receiptNumber,
  amount,
  onVoided,
  trigger,
}: VoidPaymentDialogProps) {
  const t = useTranslations("voidPayment");
  const locale = useLocale();
  const dir = locale === "ar" ? "rtl" : "ltr";

  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const trimmed = reason.trim();
  const isValid = trimmed.length >= 3;

  const handleConfirm = async () => {
    if (!isValid || isSubmitting) return;
    setIsSubmitting(true);
    try {
      await voidPayment(receiptId, trimmed);
      toast.success(t("success"));
      setReason("");
      setOpen(false);
      onVoided?.();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t("error"),
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setReason("");
      }}
    >
      <DialogTrigger asChild>
        {trigger || (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 gap-1 text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950/40 cursor-pointer"
            title={t("trigger")}
          >
            <Ban className="h-3.5 w-3.5" />
            <span>{t("trigger")}</span>
          </Button>
        )}
      </DialogTrigger>
      <DialogContent dir={dir} className="sm:max-w-[460px]">
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>
            {receiptNumber ? `#${receiptNumber}` : ""}
            {typeof amount === "number" ? ` — MAD ${amount.toFixed(2)}` : ""}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <Alert className="border-amber-500/40 bg-amber-50/90 text-amber-950 dark:border-amber-500/30 dark:bg-amber-950/30 dark:text-amber-200">
            <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
            <AlertDescription className="text-xs">
              {t("warning")}
            </AlertDescription>
          </Alert>

          <div className="space-y-2">
            <Label htmlFor={`void-reason-${receiptId}`}>
              {t("reasonLabel")}
            </Label>
            <Textarea
              id={`void-reason-${receiptId}`}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={t("reasonPlaceholder")}
              rows={3}
            />
            {!isValid && reason.length > 0 && (
              <p className="text-xs text-destructive">{t("minLengthError")}</p>
            )}
          </div>
        </div>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button
            type="button"
            variant="outline"
            onClick={() => setOpen(false)}
            disabled={isSubmitting}
          >
            {t("cancel")}
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={handleConfirm}
            disabled={!isValid || isSubmitting}
            className="gap-1.5"
          >
            {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
            {t("confirm")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
