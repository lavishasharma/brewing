import type { Query } from "../db/index";

export type Claim = {
  id: string;
  spotId: string;
  spotName: string;
  spotKind: "place" | "kiosk";
  areaName: string | null;
  claimant: string;
  evidence: string;
  status: "pending" | "approved" | "rejected";
  createdOn: string;
};

const CLAIM_SELECT = `
  select c.id, c.spot_id as "spotId", s.name as "spotName", s.kind as "spotKind",
         a.name as "areaName", u.display_name || ' (' || u.handle || ')' as claimant,
         c.evidence, c.status, c.created_at::date::text as "createdOn"
  from claims c join spots s on s.id = c.spot_id join users u on u.id = c.user_id
  left join areas a on a.id = s.area_id`;

export async function addClaim(q: Query, userId: string, spotId: string, evidence: string) {
  await q(
    `insert into claims (spot_id, user_id, evidence) values ($1::text::uuid, $2::text::uuid, $3)`,
    [spotId, userId, evidence],
  );
}

export function listMyClaims(q: Query, userId: string): Promise<Claim[]> {
  return q<Claim>(`${CLAIM_SELECT} where c.user_id = $1::text::uuid order by c.created_at desc`, [
    userId,
  ]);
}

/** The access rules return nothing here unless the visitor is an admin. */
export function listPendingClaims(q: Query, viewerId: string): Promise<Claim[]> {
  return q<Claim>(
    `${CLAIM_SELECT} where c.status = 'pending'
       and exists (select 1 from users where id = $1::text::uuid and role = 'admin')
     order by c.created_at`,
    [viewerId],
  );
}

export async function decideClaim(q: Query, claimId: string, approve: boolean) {
  await q("select decide_claim($1::text::uuid, $2::boolean)", [claimId, approve]);
}
