import { isConfigured } from "./client";
import { auth } from "./auth";
import { me } from "./me";
import { dealers } from "./dealers";
import { users } from "./users";
import { catalogue } from "./catalogue";
import { customers } from "./customers";
import { vendors, financiers, staffNames } from "./partners";
import { vehicles } from "./vehicles";
import { enquiries } from "./enquiries";
import { bookings } from "./bookings";
import { notifications } from "./notifications";
import { retails } from "./retails";
import { services } from "./services";
import { activity } from "./activity";
import { payments } from "./payments";
import { parts } from "./parts";
import { partBills } from "./partBills";
import { jobCards } from "./jobCards";
import { dashboard } from "./dashboard";

/** @type {import("../contract").DataProvider} */
export const supabaseProvider = { configured: isConfigured, auth, me, dealers, users, catalogue, customers, vendors, financiers, staffNames, vehicles, enquiries, bookings, notifications, retails, services, activity, payments, parts, partBills, jobCards, dashboard };
