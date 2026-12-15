/**
 * Dirección estructurada del concesionario (snake_case en el wire).
 * Cada campo es `null` cuando no hay dato.
 */
export interface DealershipAddressDetails {
  route: string | null;
  street_number: string | null;
  address_extra: string | null;
  postal_code: string | null;
  neighborhood: string | null;
  district: string | null;
  municipality: string | null;
  province: string | null;
}

/** En respuestas de concesionario el backend añade las líneas ya compuestas. */
export interface DealershipAddressDetailsResponse
  extends DealershipAddressDetails {
  formatted_lines: string[];
}

export type DealershipListItem = {
  id: string;
  name: string;
  slug: string;
  avatar_url?: string | null;
  banner_url?: string | null;
  description: string;
  website_url?: string | null;
  email: string;
  phone_code: string;
  phone: string;
  address: string;
  /** Opcional para tolerar un backend sin la dirección estructurada. */
  address_details?: DealershipAddressDetailsResponse | null;
  lat?: number;
  lng?: number;
  is_featured: boolean;
  show_phone: boolean;
  rating: string | null;
  created_at: string;
  updated_at: string;
  members_count: number;
  reviews_count: number;
  vehicles_count?: number;
  distance?: number | null;
};

export interface DealershipOpenTime {
  open_time: string;
  close_time: string;
}

export interface DealershipScheduleDay {
  day: number;
  open_times: DealershipOpenTime[];
}

export interface UpdateDealershipSchedulesPayload {
  schedules: DealershipScheduleDay[];
}

export type DealershipDetail = DealershipListItem & {
  members?: Array<{
    id: string;
    dealership_id: string;
    profile_id: string;
    role: "owner" | "admin" | "member";
    created_at: string;
    updated_at: string;
    profile: {
      id: string;
      name: string;
      last_name?: string;
      avatar_url?: string;
      email: string;
    };
  }>;
  schedules?: DealershipScheduleDay[];
};

export type CreateDealershipMemberInput = {
  profile_id: string;
  role: "owner" | "admin" | "member";
};

export type CreateDealershipPayload = {
  name: string;
  avatar_url: string;
  banner_url: string;
  description?: string;
  website_url?: string;
  email: string;
  phone_code: string;
  phone: string;
  show_phone?: boolean;
  address: string;
  address_details?: DealershipAddressDetails;
  lat: number;
  lng: number;
  members: CreateDealershipMemberInput[];
};

export type CreateMyDealershipPayload = Omit<CreateDealershipPayload, "members">;

export type UpdateDealershipPayload = Partial<CreateMyDealershipPayload>;
