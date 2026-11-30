from decimal import Decimal, ROUND_HALF_UP

from app.db.models import SessionExpense, SessionParticipant
from app.schemas.finance import (
    SettlementBalanceItem,
    SettlementResponse,
    SettlementTransferItem,
)


def to_paise(amount: float | Decimal) -> int:
    """Convert an INR amount to exact integer paise (1 INR = 100 paise)."""
    quantized = Decimal(str(amount)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    return int(quantized * 100)


def from_paise(paise: int) -> float:
    """Convert integer paise back to an exact 2-decimal INR float."""
    return float((Decimal(paise) / Decimal(100)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))


def calculate_settlement(
    *,
    session_id: str,
    participants: list[SessionParticipant],
    expenses: list[SessionExpense],
) -> SettlementResponse:
    """Compute equal-share balances and minimum practical transfers using integer paise."""
    if not participants:
        total_paise = sum(to_paise(exp.amount) for exp in expenses)
        return SettlementResponse(
            session_id=session_id,
            participant_count=0,
            total_expenses=from_paise(total_paise),
            equal_share_per_person=0.0,
            balances=[],
            transfers=[],
            is_settled=total_paise == 0,
            note="Add session participants to calculate per-person shares and suggested transfers.",
        )

    paid_by_id: dict[str, int] = {p.id: 0 for p in participants}
    for exp in expenses:
        if exp.payer_participant_id in paid_by_id:
            paid_by_id[exp.payer_participant_id] += to_paise(exp.amount)

    total_paise = sum(paid_by_id.values())
    n = len(participants)
    base_share = total_paise // n
    remainder = total_paise % n

    # Distribute remainder paise deterministically (1 paisa to first `remainder` participants)
    # so sum(fair_shares) == total_paise and sum(net_balances) == 0 exactly.
    shares_paise: dict[str, int] = {}
    for idx, p in enumerate(participants):
        shares_paise[p.id] = base_share + (1 if idx < remainder else 0)

    balances: list[SettlementBalanceItem] = []
    creditors: list[list[object]] = []  # [participant_id, name, remaining_paise]
    debtors: list[list[object]] = []  # [participant_id, name, owed_paise]

    for p in participants:
        paid = paid_by_id[p.id]
        share = shares_paise[p.id]
        net = paid - share
        abs_inr = from_paise(abs(net))

        if net > 0:
            status_val = "gets_back"
            label = f"Gets back ₹{abs_inr:.2f}"
            creditors.append([p.id, p.name, net])
        elif net < 0:
            status_val = "owes"
            label = f"Owes ₹{abs_inr:.2f}"
            debtors.append([p.id, p.name, -net])
        else:
            status_val = "settled"
            label = "Settled"

        balances.append(
            SettlementBalanceItem(
                participant_id=p.id,
                name=p.name,
                total_paid=from_paise(paid),
                fair_share=from_paise(share),
                net_balance=from_paise(net),
                status=status_val,
                status_label=label,
            )
        )

    # Greedy matching from largest debtor & largest creditor minimizes transfer count
    creditors.sort(key=lambda item: int(item[2]), reverse=True)
    debtors.sort(key=lambda item: int(item[2]), reverse=True)

    transfers: list[SettlementTransferItem] = []
    c_idx = 0
    d_idx = 0

    while d_idx < len(debtors) and c_idx < len(creditors):
        debtor_id, debtor_name, debtor_owes = debtors[d_idx]
        creditor_id, creditor_name, creditor_gets = creditors[c_idx]
        owe_amt = int(debtor_owes)
        get_amt = int(creditor_gets)

        transfer_paise = min(owe_amt, get_amt)
        if transfer_paise > 0 and str(debtor_id) != str(creditor_id):
            transfers.append(
                SettlementTransferItem(
                    from_participant_id=str(debtor_id),
                    from_name=str(debtor_name),
                    to_participant_id=str(creditor_id),
                    to_name=str(creditor_name),
                    amount=from_paise(transfer_paise),
                )
            )

        debtors[d_idx][2] = owe_amt - transfer_paise
        creditors[c_idx][2] = get_amt - transfer_paise

        if int(debtors[d_idx][2]) == 0:
            d_idx += 1
        if int(creditors[c_idx][2]) == 0:
            c_idx += 1

    equal_share_display = from_paise(
        int((Decimal(total_paise) / Decimal(n)).quantize(Decimal("1"), rounding=ROUND_HALF_UP))
    )

    return SettlementResponse(
        session_id=session_id,
        participant_count=n,
        total_expenses=from_paise(total_paise),
        equal_share_per_person=equal_share_display,
        balances=balances,
        transfers=transfers,
        is_settled=len(transfers) == 0,
        note=(
            "All participants are settled."
            if len(transfers) == 0
            else "Suggested transfers only — BazaarBol does not mark payments as completed automatically."
        ),
    )
