import { format } from "date-fns";
import { ROLE_LABELS } from "@/domain/constants";

/** When a follow-up or call was logged, and by which login: "24/12/2026, 4:10 pm · Sale". */
export const madeBy = (f) => [format(new Date(f.createdAt), "dd/MM/yyyy, h:mm a"), ROLE_LABELS[f.createdByRole]].filter(Boolean).join(" · ");
