import { useAuth } from "@/contexts/AuthContext";

/**
 * Permission helper.
 *
 * DB/RLS rule summary:
 * - Admin/Manager can manage everything.
 * - Any authenticated user can manage ONLY the shipments/readings they own
 *   (created_by = auth.uid()).
 *
 * UI should follow the same rule so users can edit what the DB allows.
 */
export const useRole = () => {
  const { role, user } = useAuth();

  const isAdmin = role === "admin";
  const isManager = role === "manager";
  const isViewer = role === "viewer";
  const canManageAll = isAdmin || isManager;

  // Any authenticated user can create their own shipments/readings.
  const canCreate = !!user;

  // Can edit a specific shipment (or any record tied to that shipment).
  const canEditShipment = (createdBy?: string | null) => {
    if (!user) return false;
    return canManageAll || (createdBy != null && createdBy === user.id);
  };

  return {
    role,
    userId: user?.id ?? null,
    isAdmin,
    isManager,
    isViewer,
    canManageAll,
    canCreate,
    canEditShipment,
  };
};
