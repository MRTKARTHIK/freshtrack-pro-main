import { supabase } from "@/integrations/supabase/client";
import { useRole } from "@/hooks/useRole";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { AlertTriangle } from "lucide-react";
import { useState } from "react";

/**
 * Demo helper:
 * New users are usually created with the `viewer` role. Viewers cannot create/edit shipments.
 * This banner lets the *first* user bootstrap themselves to `manager` for demo/testing.
 */
export default function ViewerModeBanner() {
  const { isViewer } = useRole();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);

  if (!isViewer) return null;

  const enableManagerMode = async () => {
    setLoading(true);
    const { data, error } = await supabase.rpc("bootstrap_manager");
    if (error) {
      toast({
        title: "Cannot enable editing",
        description: error.message,
        variant: "destructive",
      });
      setLoading(false);
      return;
    }

    if (data === true) {
      toast({
        title: "Manager mode enabled",
        description: "Reloading so you can create/edit shipments.",
      });
      // Reload to re-fetch role and unlock edit UI.
      window.location.reload();
    } else {
      toast({
        title: "Viewer mode",
        description: "A manager/admin already exists. Ask them to assign you a role in Supabase user_roles.",
        variant: "destructive",
      });
      setLoading(false);
    }
  };

  return (
    <div className="mb-4 flex flex-col gap-2 rounded-lg border border-amber-200 bg-amber-50 p-4 text-amber-900 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-2">
        <AlertTriangle className="mt-0.5 h-4 w-4" />
        <div>
          <div className="font-semibold">You are in Viewer mode</div>
          <div className="text-sm opacity-90">
            Viewers can’t create/edit shipments. For demo, enable Manager mode.
          </div>
        </div>
      </div>
      <Button onClick={enableManagerMode} disabled={loading} className="sm:w-auto">
        {loading ? "Enabling..." : "Enable Manager Mode"}
      </Button>
    </div>
  );
}
