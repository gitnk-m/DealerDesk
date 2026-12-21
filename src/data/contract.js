// The data contract: every function the screens may call, whichever backend serves it.
// Today the only provider is ./supabase. A future ./http provider (our own REST API) or
// ./local provider (offline database) must implement exactly these functions with the
// same inputs, outputs and errors. Screens import `data` from "@/data", never a provider.
//
// Conventions
//   * Objects use camelCase field names (dealerId, ownerId, createdAt). Providers convert.
//   * Dates are "YYYY-MM-DD" strings; timestamps are ISO strings.
//   * Every failure is thrown as a DataError (./errors.js) with a message fit to show the user.

/**
 * @typedef {"master" | "admin" | "executive"} Role
 *
 * @typedef {Object} Profile
 * @property {string} id
 * @property {string|null} dealerId     null for Master
 * @property {Role} role
 * @property {string} fullName
 * @property {string|null} email
 * @property {string|null} mobile
 * @property {boolean} active
 *
 * @typedef {Object} Dealer
 * @property {string} id
 * @property {string} name
 * @property {string|null} city
 * @property {string} subscriptionStart
 * @property {string} subscriptionEnd
 * @property {number} executiveLimit
 * @property {boolean} isTrial
 * @property {boolean} suspended
 *
 * @typedef {"trial"|"active"|"expiring"|"grace"|"suspended"} SubscriptionStatus
 *
 * @typedef {Object} Me
 * @property {Profile|null} profile            null if the login has no DealerDesk profile
 * @property {Dealer|null} dealer              null for Master, or when access is blocked
 * @property {SubscriptionStatus|null} subscription
 *
 * @typedef {Object} DealerRecord          a dealer as Master sees it
 * @property {string} id
 * @property {string} name
 * @property {string|null} city
 * @property {string|null} phone
 * @property {string|null} email
 * @property {boolean} isTrial
 * @property {string} subscriptionStart
 * @property {string} subscriptionEnd
 * @property {number} executiveLimit
 * @property {number} serviceReminderDays
 * @property {boolean} suspended
 * @property {string|null} notes
 * @property {SubscriptionStatus} status
 * @property {number} [admins]              active admins (list only)
 * @property {number} [executives]          active executives (list only)
 * @property {number} version               pass back to update() to detect clashing edits
 *
 * @typedef {Object} DealerInput           any of the editable DealerRecord fields
 *
 * @typedef {Object} NewUser
 * @property {string} [dealerId]            Master: the dealer to add an Admin to. Admin: leave out (adds an Executive).
 * @property {string} fullName
 * @property {string} email
 * @property {string} password              at least 8 characters
 * @property {string} [mobile]
 *
 * @typedef {Object} SaleDetails          taken at retail; all required except pan and altMobile
 * @property {string} address
 * @property {string} pincode             6 digits
 * @property {"S/O"|"D/O"|"W/O"|"C/O"} guardianRelation
 * @property {string} guardianName
 * @property {string} dob                 "YYYY-MM-DD", 18 or older
 * @property {string} aadhaar             12 digits, checksum checked
 * @property {string} [pan]               ABCDE1234F
 * @property {string} [altMobile]         10 digits, not the main mobile
 * @property {string} nomineeName
 * @property {string} nomineeRelation     Spouse, Father, Mother, Son, Daughter, Brother, Sister or Other
 * @property {string} nomineeDob          "YYYY-MM-DD"
 * @property {string} rtoCode             RTO office code, like TN25
 *
 * @typedef {Object} UserWithCount        a login with how many customers it owns
 * @property {string} id
 * @property {Role} role
 * @property {string} fullName
 * @property {string|null} email
 * @property {string|null} mobile
 * @property {boolean} active
 * @property {number} customers
 *
 * @typedef {Object} ServiceStep          one row of a model's service schedule
 * @property {string} name
 * @property {number} dueAfterDays          days after retail
 * @property {number|null} dueAfterKm
 * @property {"free"|"paid"} serviceType
 *
 * @typedef {Object} Customer             owned by the executive who added them
 * @property {string} id
 * @property {string} ownerId
 * @property {string} ownerName
 * @property {string} name
 * @property {string} mobile                10 digits, unique per dealer
 * @property {string|null} address
 * @property {string|null} notes
 * @property {number} version
 *
 * @typedef {Object} Enquiry
 * @property {string} id
 * @property {string} customerId
 * @property {string} customerName
 * @property {string} customerMobile
 * @property {string} ownerId
 * @property {string} ownerName
 * @property {string} modelId
 * @property {string} modelName             "Honda Activa 6G"
 * @property {string|null} variantId
 * @property {string} variantName
 * @property {string|null} colour
 * @property {"walk_in"|"phone"|"referral"|"other"} source
 * @property {"open"|"booked"|"lost"|"cancelled"|"retailed"} status
 * @property {string|null} lostReason
 * @property {string|null} nextFollowUpOn   "YYYY-MM-DD", open enquiries only
 *
 * @typedef {Object} Partner              a vendor (supplies bikes) or financier (funds customers)
 * @property {string} id
 * @property {string} name
 * @property {string|null} contactPerson
 * @property {string|null} mobile
 * @property {string|null} city
 * @property {string|null} [gstin]          vendors only
 * @property {string|null} notes
 * @property {boolean} hidden
 * @property {number} version
 *
 * @typedef {Object} PartnerList
 * @property {() => Promise<Partner[]>} list                                   hidden ones included
 * @property {(dealerId: string, input: Object) => Promise<Partner>} create     Admin only
 * @property {(id: string, version: number, input: Object) => Promise<Partner>} update
 * @property {(id: string, version: number) => Promise<Partner>} hide
 * @property {(id: string, version: number) => Promise<Partner>} restore
 *
 * @typedef {Object} Vehicle
 * @property {string} id
 * @property {string} chassisNo
 * @property {string} engineNo
 * @property {string} colour
 * @property {string} receivedOn
 * @property {"in_stock"|"blocked"|"retailed"|"returned_to_vendor"} status
 * @property {string|null} returnedOn
 * @property {string|null} returnReason
 * @property {string} vendorId
 * @property {string} vendorName
 * @property {string} variantId
 * @property {string} variantName
 * @property {string} modelName
 * @property {string} manufacturerName
 * @property {number} version
 *
 * @typedef {Object} Session
 * @property {{ id: string, email: string }} user
 */

/**
 * @typedef {Object} DataProvider
 * @property {boolean} configured                         false if the backend settings are missing
 * @property {Object} auth
 * @property {(creds: {email: string, password: string}) => Promise<Session>} auth.signIn
 * @property {() => Promise<void>} auth.signOut
 * @property {() => Promise<Session|null>} auth.getSession
 * @property {(cb: (session: Session|null) => void) => (() => void)} auth.onAuthChange   returns unsubscribe
 * @property {() => Promise<void>} auth.recordLogin       writes "signed in" to the activity log
 * @property {(p: {currentPassword: string, newPassword: string}) => Promise<void>} auth.changePassword
 * @property {Object} me
 * @property {(userId: string) => Promise<Me>} me.get
 * @property {Object} dealers
 * @property {() => Promise<DealerRecord[]>} dealers.list                 Master only
 * @property {(id: string) => Promise<DealerRecord|null>} dealers.get
 * @property {(input: DealerInput) => Promise<DealerRecord>} dealers.create        Master only
 * @property {(id: string, version: number, changes: DealerInput) => Promise<DealerRecord>} dealers.update   Master only; throws code "conflict" if changed meanwhile
 * @property {(id: string) => Promise<void>} dealers.recordMasterVisit   Master only; logged, hidden from the dealer
 * @property {Object} users
 * @property {(dealerId: string) => Promise<Profile[]>} users.listForDealer
 * @property {(user: NewUser) => Promise<{id: string}>} users.create
 * @property {(dealerId?: string) => Promise<UserWithCount[]>} users.listWithCounts
 * @property {(id: string, active: boolean) => Promise<void>} users.setActive
 * @property {(userId: string, password: string) => Promise<void>} users.resetPassword   Admin: own executives; Master: dealer admins
 * @property {Object} catalogue                                     reads: everyone; writes: Admin only
 * @property {() => Promise<Object[]>} catalogue.tree             manufacturers → models (services, variants)
 * @property {Function} catalogue.createManufacturer   (dealerId, name)
 * @property {Function} catalogue.renameManufacturer   (id, version, name)
 * @property {Function} catalogue.hideManufacturer     (id, version)
 * @property {Function} catalogue.createModel          ({ manufacturerId, name, services: ServiceStep[] })
 * @property {Function} catalogue.renameModel          (id, version, name)
 * @property {Function} catalogue.setModelServices     (modelId, services: ServiceStep[])
 * @property {Function} catalogue.hideModel            (id, version)
 * @property {Function} catalogue.createVariant        (dealerId, { modelId, name })
 * @property {Function} catalogue.renameVariant        (id, version, name)
 * @property {Function} catalogue.hideVariant          (id, version)
 * @property {Object} customers
 * @property {() => Promise<Customer[]>} customers.list                      executive: own; admin: all
 * @property {(ownerId: string) => Promise<Object[]>} customers.listByOwner
 * @property {(id: string, version: number, c: {name, mobile, address, notes, pincode?, guardianRelation?, guardianName?, dob?, aadhaar?, pan?, altMobile?}) => Promise<void>} customers.update
 * @property {(customerId: string, toOwnerId: string, reason: string) => Promise<void>} customers.move        Admin only
 * @property {(fromOwnerId: string, toOwnerId: string, reason: string) => Promise<number>} customers.moveAll  Admin only
 * @property {PartnerList} vendors
 * @property {PartnerList} financiers
 * @property {Object} vehicles
 * @property {() => Promise<Vehicle[]>} vehicles.list
 * @property {(d: {dealerId: string, vendorId: string, receivedOn: string, items: Object[]}) => Promise<void>} vehicles.receive   Admin only; all or nothing
 * @property {(id: string, version: number, changes: Object) => Promise<void>} vehicles.update     Admin only, in stock only
 * @property {(id: string, returnedOn: string, reason: string) => Promise<void>} vehicles.returnToVendor   Admin only, in stock only
 * @property {(id: string, reason: string) => Promise<void>} vehicles.remove   Admin only, in stock only
 * @property {Object} enquiries
 * @property {() => Promise<Enquiry[]>} enquiries.list                       executive: own; admin: all
 * @property {(enquiryId: string) => Promise<Object[]>} enquiries.followUps   newest first
 * @property {(mobile: string) => Promise<{status: "new"|"found"|"other_executive", customerId?: string}>} enquiries.checkMobile
 * @property {(e: Object) => Promise<string>} enquiries.create                new or existing customer + enquiry, all or nothing
 * @property {(id: string, version: number, e: {modelId, variantId, colour, source}) => Promise<void>} enquiries.update   open ones only
 * @property {Object} bookings
 * @property {() => Promise<Object[]>} bookings.list                        executive: own; admin: all
 * @property {(b: {enquiryId, variantId, colour, expectedDeliveryOn?, vehicleId?}) => Promise<string>} bookings.create   closes the enquiry as booked
 * @property {(bookingId: string, vehicleId: string) => Promise<void>} bookings.block
 * @property {(bookingId: string, reason: string) => Promise<void>} bookings.release   vehicle back to stock
 * @property {(bookingId: string, reason: string) => Promise<void>} bookings.cancel    any blocked vehicle back to stock
 * @property {(id: string, version: number, date: string|null) => Promise<void>} bookings.setExpectedDelivery
 * @property {Object} retails
 * @property {() => Promise<Object[]>} retails.list                         executive: own; admin: all; returned included
 * @property {(retailId: string) => Promise<Object[]>} retails.services     service schedule with status
 * @property {(bookingId: string, r: {invoiceNo, retailDate, paymentMethod: "cash"|"finance", financierId?, details: SaleDetails}) => Promise<string>} retails.record
 * @property {(retailId: string, details: SaleDetails) => Promise<void>} retails.saveDetails   active sale; owner or admin
 * @property {(retailId: string, i: {insurer, policyNo, insuranceStart}) => Promise<void>} retails.saveInsurance
 * @property {(retailId: string, registrationNo: string) => Promise<void>} retails.saveRegistration   after insurance
 * @property {(retailId: string, returnedOn: string, reason: string) => Promise<void>} retails.returnFromCustomer   Admin only
 * @property {Object} services
 * @property {() => Promise<Object[]>} services.list                        executive: own customers'; admin: all; with status
 * @property {(serviceId: string) => Promise<Object[]>} services.followUps   call log, newest first
 * @property {(serviceId: string, f: {note, outcome: "follow_up"|"done"|"skipped", nextFollowUpOn?, doneOn?, kmReading?, skipReason?}) => Promise<string>} services.logFollowUp
 * @property {(dealerId: string) => Promise<number>} services.reminderDays   days before due that a service becomes Due
 * @property {(days: number) => Promise<void>} services.setReminderDays    Admin only, 0 to 60
 * @property {Object} activity
 * @property {(q: {from?: string, to?: string, dealerId?: string, before?: number}) => Promise<{entries: Object[], hasMore: boolean}>} activity.list
 *           newest first, 200 at a time; admin: own dealership without Master visits; Master: all dealers
 * @property {Object} notifications
 * @property {() => Promise<Object[]>} notifications.list                   mine, newest 50
 * @property {(ids: string[]) => Promise<void>} notifications.markRead
 * @property {() => Promise<number>} notifications.makeReminders          today's reminders; once a day per person
 * @property {(enquiryId: string, f: {note, outcome: "follow_up"|"lost", nextFollowUpOn?, lostReason?}) => Promise<string>} enquiries.logFollowUp
 */

export {};
