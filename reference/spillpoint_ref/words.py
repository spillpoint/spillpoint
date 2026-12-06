"""Small pieces of the reference's words, shared by its messages, reasons and warnings."""

import re


def possessive(name) -> str:
    """A name's possessive, as the engine and the page write one (11n2, item 5; 11o): "Other employees'" for a name
    ending in s after a lowercase letter; "Angel S's", "Fund III's" and every other name with "'s"."""
    text = str(name)
    return f"{text}'" if re.search(r"[a-z]s$", text) else f"{text}'s"
