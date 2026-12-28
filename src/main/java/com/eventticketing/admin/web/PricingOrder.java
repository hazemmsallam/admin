package com.eventticketing.admin.web;

import com.eventticketing.admin.client.dto.PricingResponse;
import com.eventticketing.admin.client.dto.SectionResponse;

import java.math.BigInteger;
import java.util.Comparator;
import java.util.regex.Pattern;

/** The edit form and the saved price list must agree even when the API lists rows in insertion order. */
final class PricingOrder {
    private PricingOrder() {}

    private static final Pattern PART = Pattern.compile("([0-9٠-٩۰-۹]+)|[^0-9٠-٩۰-۹]+");
    private static final Comparator<String> NAMES = Comparator.nullsLast(PricingOrder::compareNames);
    static final Comparator<SectionResponse> SECTIONS =
            Comparator.comparing(SectionResponse::name, NAMES).thenComparing(SectionResponse::id);
    static final Comparator<PricingResponse> PRICES =
            Comparator.comparing(PricingResponse::sectionName, NAMES).thenComparing(PricingResponse::sectionId);

    private static int compareNames(String left, String right) {
        var a = PART.matcher(left.strip());
        var b = PART.matcher(right.strip());
        while (a.find()) {
            if (!b.find()) return 1;
            boolean numeric = a.group(1) != null;
            if (numeric != (b.group(1) != null)) return numeric ? -1 : 1;
            // Arabic-Indic and Latin digits have equal values, even inside long section labels.
            int comparison = numeric
                    ? new BigInteger(a.group()).compareTo(new BigInteger(b.group()))
                    : a.group().compareToIgnoreCase(b.group());
            if (comparison != 0) return comparison;
        }
        return b.find() ? -1 : 0;
    }
}
