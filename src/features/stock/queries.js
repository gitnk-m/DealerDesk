import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { data } from "@/data";

export const vehicleKeys = { list: () => ["vehicles", "list"] };

export const useVehicles = () => useQuery({ queryKey: vehicleKeys.list(), queryFn: () => data.vehicles.list() });

/** Any stock change: fn receives data.vehicles. Refreshes the list (and notifications) afterwards. */
export function useVehicleChange() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (fn) => fn(data.vehicles),
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ["vehicles"] });
      qc.invalidateQueries({ queryKey: ["notifications"] });
    },
  });
}

/** Chassis/engine numbers as the database stores them: capitals, no spaces or hyphens. */
export const cleanCode = (text) => text.toUpperCase().replace(/[\s-]/g, "");
export const CHASSIS = /^[A-Z0-9]{17}$/;
export const ENGINE = /^[A-Z0-9]{5,20}$/;
