from .rx_models import ConfirmedPrescription

def read_prescription(conn, cipher, member_id):
    row = conn.execute(
        "SELECT encrypted, confirmed_at FROM member_prescriptions WHERE member_id=%s",
        (member_id,),
    ).fetchone()
    if row is None:
        return None, None
    prescription = ConfirmedPrescription.model_validate_json(cipher.decrypt(bytes(row["encrypted"])))
    return prescription, row["confirmed_at"]

def save_prescription(conn, cipher, member_id, prescription):
    encrypted = cipher.encrypt(prescription.model_dump_json().encode())
    return conn.execute("""INSERT INTO member_prescriptions (member_id, encrypted)
        VALUES (%s,%s) ON CONFLICT (member_id) DO UPDATE
        SET encrypted=excluded.encrypted, confirmed_at=now()
        RETURNING confirmed_at""", (member_id, encrypted)).fetchone()["confirmed_at"]
