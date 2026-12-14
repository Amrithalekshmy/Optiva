from .request_matching import matches

def find_cycle(start, offers):
    """Find a two- or three-person directed cycle rooted at the caller's request."""
    def compatible(left, right):
        return left["buyer_id"] != right["buyer_id"] and matches(left, right["offered"])
    for second in offers:
        if not compatible(start, second):
            continue
        if compatible(second, start):
            return [start, second]
        for third in offers:
            if compatible(second, third) and compatible(third, start):
                return [start, second, third]
    return None
