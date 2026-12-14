"""Manage optician access with a trusted operator database session."""
import argparse
import os
from uuid import UUID

import psycopg

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("member_id", type=UUID)
    change = parser.add_mutually_exclusive_group(required=True)
    change.add_argument("--clinic", help="Clinic name verified outside Optiva by the operator")
    change.add_argument("--revoke", action="store_true")
    args = parser.parse_args()
    with psycopg.connect(os.environ["DATABASE_URL"]) as conn:
        if args.revoke:
            conn.execute("UPDATE optiva.opticians SET active=false WHERE member_id=%s", (args.member_id,))
            conn.execute("""UPDATE optiva.passport_checks SET status='cancelled'
                WHERE optician_id=%s AND status='pending'""", (args.member_id,))
        else:
            clinic = args.clinic.strip()
            if not 2 <= len(clinic) <= 100:
                parser.error("Enter a clinic name between 2 and 100 characters.")
            conn.execute("""INSERT INTO optiva.opticians (member_id,clinic) VALUES (%s,%s)
                ON CONFLICT (member_id) DO UPDATE SET clinic=excluded.clinic,approved_at=now(),active=true""",
                (args.member_id,clinic))

if __name__ == "__main__":
    main()
