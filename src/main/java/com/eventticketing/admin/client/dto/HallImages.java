package com.eventticketing.admin.client.dto;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

import java.util.HashSet;
import java.util.List;
import java.util.regex.Pattern;

/** Ordered public paths. The first image is the gallery cover. */
@JsonIgnoreProperties(ignoreUnknown = true)
public record HallImages(List<String> imageUrls) {
    private static final Pattern PATH = Pattern.compile("/uploads/[0-9a-f]{32}\\.(jpg|png|webp|gif)");

    public static boolean accepts(String path) {
        return path != null && PATH.matcher(path).matches();
    }

    public boolean valid() {
        return imageUrls != null && imageUrls.size() <= 10
                && new HashSet<>(imageUrls).size() == imageUrls.size()
                && imageUrls.stream().allMatch(HallImages::accepts);
    }
}
