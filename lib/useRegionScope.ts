"use client";

import { useEffect, useState } from "react";

export interface RegionScopeState {
  loading: boolean;
  role: string | null;
  regionCode: string | null;
  regionName: string | null;
  provCode: string;
  provName: string | null;
  kabCode: string;
  kabName: string | null;
  isNational: boolean;
  isProvAdmin: boolean;
  isKabAdmin: boolean;
  scopeBadge: string | null;
}

const INITIAL_STATE: RegionScopeState = {
  loading: true,
  role: null,
  regionCode: null,
  regionName: null,
  provCode: "",
  provName: null,
  kabCode: "",
  kabName: null,
  isNational: false,
  isProvAdmin: false,
  isKabAdmin: false,
  scopeBadge: null,
};

let cachedScope: RegionScopeState | null = null;
let inflightPromise: Promise<RegionScopeState> | null = null;

function buildScopeFromUser(u: {
  role?: string | null;
  region_code?: string | null;
  region_name?: string | null;
  prov_name?: string | null;
}): RegionScopeState {
  const role = u.role ?? null;
  const regionCode = u.region_code ?? null;
  const regionName = u.region_name ?? null;
  const isProvAdmin = role === "admin_provinsi" && Boolean(regionCode);
  const isKabAdmin = role === "admin_kabkota" && Boolean(regionCode);
  const isNational = role === "superadmin" || role === "admin_nasional";

  const provCode =
    isProvAdmin || isKabAdmin
      ? (regionCode ?? "").split(".")[0] ?? ""
      : "";
  const kabCode = isKabAdmin ? regionCode ?? "" : "";

  const provName = isProvAdmin
    ? regionName
    : isKabAdmin
      ? u.prov_name ?? null
      : null;
  const kabName = isKabAdmin ? regionName : null;

  let scopeBadge: string | null = null;
  if (isProvAdmin) {
    scopeBadge = `Admin Provinsi · ${regionName ?? regionCode}`;
  } else if (isKabAdmin) {
    scopeBadge = `Admin Kab/Kota · ${regionName ?? regionCode}`;
  }

  return {
    loading: false,
    role,
    regionCode,
    regionName,
    provCode,
    provName,
    kabCode,
    kabName,
    isNational,
    isProvAdmin,
    isKabAdmin,
    scopeBadge,
  };
}

export function useRegionScope(): RegionScopeState {
  const [state, setState] = useState<RegionScopeState>(
    cachedScope ?? INITIAL_STATE
  );

  useEffect(() => {
    if (cachedScope) {
      setState(cachedScope);
      return;
    }
    if (!inflightPromise) {
      inflightPromise = fetch("/api/auth/me")
        .then((r) => (r.ok ? r.json() : null))
        .then((json) => {
          const u = json?.user;
          const next = u ? buildScopeFromUser(u) : { ...INITIAL_STATE, loading: false };
          cachedScope = next;
          return next;
        })
        .catch(() => ({ ...INITIAL_STATE, loading: false }))
        .finally(() => {
          inflightPromise = null;
        });
    }
    let mounted = true;
    inflightPromise.then((res) => {
      if (mounted) setState(res);
    });
    return () => {
      mounted = false;
    };
  }, []);

  return state;
}
