"""Is a sale really a sale? Compares its price with what the same store charged before the sale started."""
from datetime import timedelta
from statistics import median

WINDOW = timedelta(days=120)
PERMANENT = timedelta(days=180)
SAME = .03  # below three percent nobody would notice the difference


def observations(prices, checks, before):
    """One per week, so that months with a single check and months with daily ones count the same: [(day, paid, on sale)]."""
    weeks, i, current = {}, 0, None
    for day in checks:
        while i < len(prices) and prices[i].day <= day:
            current = prices[i]
            i += 1
        if current and current.regular and before - WINDOW <= day < before:
            weeks[day.isocalendar()[:2]] = (day, current.paid(day), current.on_sale(day))
    return list(weeks.values())


def judge(prices, checks, today):
    """(verdict, usual price, how many checks, how many of them on sale). Only for a product that is on sale today.

    lowest     cheaper than at any check before
    repeats    cheaper than usual, but it was at least this cheap before
    same       the crossed-out price was not the usual one: this is
    dearer     it usually costs less than on this sale
    permanent  the sale has been going on for half a year, or has no end
    new        too little is known about the time before the sale
    """
    now = prices[-1]
    if now.end and now.start and now.end - now.start > PERMANENT or now.start and today - now.start > PERMANENT:
        return 'permanent', 0, 0, 0
    seen = observations(prices, checks, now.start or today)
    if len(seen) < 2:
        return 'new', 0, len(seen), 0
    paid = [p for _, p, _ in seen]
    usual = round(median(paid), 2)
    saving = 1 - now.sale / usual
    if saving <= -SAME:
        verdict = 'dearer'
    elif saving < SAME:
        verdict = 'same'
    elif now.sale < min(paid) * .99:
        verdict = 'lowest'
    else:
        verdict = 'repeats'
    return verdict, usual, len(seen), sum(on for _, _, on in seen)
