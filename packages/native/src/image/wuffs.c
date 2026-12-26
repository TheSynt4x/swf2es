// Decodes one PNG, JPEG or GIF through Wuffs, unchanged, into straight
// (not premultiplied) RGBA: a GIF's first frame on its logical screen,
// transparent where the frame does not reach. Wuffs is memory safe, so a
// corrupt image is an error, never a stray read or write; it allocates
// nothing itself, and the decoder, its work buffer and the pixels come
// from root.zig's arena.
#include <stddef.h>
#include <stdint.h>

#define WUFFS_IMPLEMENTATION
#define WUFFS_CONFIG__STATIC_FUNCTIONS
#define WUFFS_CONFIG__MODULES
#define WUFFS_CONFIG__MODULE__BASE
#define WUFFS_CONFIG__MODULE__ADLER32
#define WUFFS_CONFIG__MODULE__CRC32
#define WUFFS_CONFIG__MODULE__DEFLATE
#define WUFFS_CONFIG__MODULE__ZLIB
#define WUFFS_CONFIG__MODULE__PNG
#define WUFFS_CONFIG__MODULE__JPEG
#define WUFFS_CONFIG__MODULE__LZW
#define WUFFS_CONFIG__MODULE__GIF
#include "release/c/wuffs-v0.4.c"

// The formats, as root.zig numbers them.
enum { FORMAT_PNG = 0, FORMAT_JPEG = 1, FORMAT_GIF = 2 };

// Statuses, as root.zig's.
enum { DONE = 0, CORRUPT = -1, NO_MEMORY = -3, FORMAT = -5, SIZE = -6 };

// root.zig's arena: n bytes, 16-aligned, or NULL.
void *swf2es_image_alloc(size_t n);

static wuffs_base__image_decoder *decoder(int format) {
  // Each decoder zeroed by its initialize, which Wuffs asks of memory it did not allocate.
  switch (format) {
  case FORMAT_PNG: {
    wuffs_png__decoder *d = swf2es_image_alloc(sizeof__wuffs_png__decoder());
    if (!d || wuffs_png__decoder__initialize(d, sizeof__wuffs_png__decoder(), WUFFS_VERSION, 0)
                  .repr) {
      return NULL;
    }

    return wuffs_png__decoder__upcast_as__wuffs_base__image_decoder(d);
  }
  case FORMAT_JPEG: {
    wuffs_jpeg__decoder *d = swf2es_image_alloc(sizeof__wuffs_jpeg__decoder());
    if (!d || wuffs_jpeg__decoder__initialize(d, sizeof__wuffs_jpeg__decoder(), WUFFS_VERSION, 0)
                  .repr) {
      return NULL;
    }

    return wuffs_jpeg__decoder__upcast_as__wuffs_base__image_decoder(d);
  }
  case FORMAT_GIF: {
    wuffs_gif__decoder *d = swf2es_image_alloc(sizeof__wuffs_gif__decoder());
    if (!d || wuffs_gif__decoder__initialize(d, sizeof__wuffs_gif__decoder(), WUFFS_VERSION, 0)
                  .repr) {
      return NULL;
    }

    wuffs_base__image_decoder *base = wuffs_gif__decoder__upcast_as__wuffs_base__image_decoder(d);
    // As browsers read GIFs: LZW data past a frame's last pixel is ignored, not an error.
    wuffs_base__image_decoder__set_quirk(base, WUFFS_GIF__QUIRK_IGNORE_TOO_MUCH_PIXEL_DATA, 1);
    return base;
  }
  default:
    return NULL;
  }
}

// As Flash reads a PNG, measured in adl: each chunk's CRC checked, an
// ancillary one's too, which Wuffs skips unchecked, from IHDR through the
// run of IDATs, and nothing after it, where Flash wants only a byte or
// more past the last IDAT, not a whole IEND. (Flash also shows a PNG
// whose zlib stream ends before an IDAT with a wrong CRC, which this
// refuses.)
static bool png_chunks(const uint8_t *data, size_t size) {
  wuffs_crc32__ieee_hasher *crc = swf2es_image_alloc(sizeof__wuffs_crc32__ieee_hasher());
  if (!crc || size < 8) {
    return false;
  }

  bool idat = false;
  size_t at = 8;
  while (size - at >= 8) {
    uint32_t length = wuffs_base__peek_u32be__no_bounds_check(data + at);
    const uint8_t *type = data + at + 4;
    bool is_idat = memcmp(type, "IDAT", 4) == 0;
    if (idat && !is_idat) {
      return true;
    }

    if (length > size - at - 12 || size - at < 12) {
      return false;
    }

    if (wuffs_crc32__ieee_hasher__initialize(crc, sizeof__wuffs_crc32__ieee_hasher(),
                                             WUFFS_VERSION, 0)
            .repr ||
        wuffs_crc32__ieee_hasher__update_u32(
            crc, wuffs_base__make_slice_u8((uint8_t *)type, (size_t)length + 4)) !=
            wuffs_base__peek_u32be__no_bounds_check(type + 4 + length)) {
      return false;
    }

    idat = is_idat;
    at += (size_t)length + 12;
  }

  return idat && at < size;
}

// Where the data of a JPEG's first scan starts, after its SOS, walking the
// markers as Wuffs walks them; 0 for a JPEG without a scan before its EOI:
// Wuffs decodes one without an error and without writing a pixel, which
// Flash refuses (IOError 2124). With `whole`, 0 too for one that does not
// go on to its EOI, the data of its scans passed over.
static size_t jpeg_scan(const uint8_t *data, size_t size, bool whole) {
  size_t scan = 0;
  size_t at = 2;
  while (at < size) {
    if (data[at++] != 0xff) {
      continue;
    }

    while (at < size && data[at] == 0xff) {
      at++;
    }

    if (at >= size) {
      return 0;
    }

    uint8_t marker = data[at++];
    if (marker == 0xd9) {
      return scan;
    } else if (marker == 0 || (marker >= 0xd0 && marker <= 0xd8)) {
      continue;
    }

    if (size - at < 2) {
      return 0;
    }

    uint32_t length = wuffs_base__peek_u16be__no_bounds_check(data + at);
    if (length < 2 || length > size - at) {
      return 0;
    }

    at += length;
    if (marker == 0xda && scan == 0) {
      scan = at;
      if (!whole) {
        return scan;
      }
    }
  }

  return 0;
}

// Whether a GIF goes on to the end of its first frame's data.
static bool gif_frame(const uint8_t *data, size_t size) {
  if (size < 13) {
    return false;
  }

  size_t at = 13 + (data[10] & 0x80 ? (size_t)6 << (data[10] & 7) : 0);
  while (at < size) {
    uint8_t block = data[at++];
    if (block == 0x2c) {
      if (size - at < 10) {
        return false;
      }

      // Its descriptor, its palette and its literal width.
      at += 10 + (data[at + 8] & 0x80 ? (size_t)6 << (data[at + 8] & 7) : 0);
    } else if (block == 0x21) {
      at++;
    } else {
      return false;
    }

    uint8_t length;
    do {
      if (at >= size) {
        return false;
      }

      length = data[at];
      at += (size_t)length + 1;
    } while (length > 0);

    if (block == 0x2c) {
      return true;
    }
  }

  return false;
}

typedef struct {
  wuffs_base__image_decoder *decoder;
  wuffs_base__io_buffer src;
  wuffs_base__image_config config;
  uint32_t width;
  uint32_t height;
} image;

// Read as far as an image's size, which must be of at most `limit` pixels.
static int image_begin(image *self, const uint8_t *data, size_t size, int format, uint64_t limit) {
  self->decoder = decoder(format);
  if (!self->decoder) {
    return format < FORMAT_PNG || format > FORMAT_GIF ? FORMAT : NO_MEMORY;
  }

  if ((format == FORMAT_PNG && !png_chunks(data, size)) ||
      (format == FORMAT_JPEG && !jpeg_scan(data, size, false))) {
    return CORRUPT;
  }

  // The whole file, its end the input's. Checksums are checked, zlib's
  // Adler-32 too, which Chrome ignores but Flash does not.
  self->src = wuffs_base__ptr_u8__reader((uint8_t *)data, size, true);
  self->config = (wuffs_base__image_config){0};
  if (wuffs_base__image_decoder__decode_image_config(self->decoder, &self->config, &self->src)
          .repr) {
    return CORRUPT;
  }

  self->width = wuffs_base__pixel_config__width(&self->config.pixcfg);
  self->height = wuffs_base__pixel_config__height(&self->config.pixcfg);
  if (self->width == 0 || self->height == 0 || (uint64_t)self->width * self->height > limit) {
    return SIZE;
  }

  return DONE;
}

// Whether Wuffs reads a JPEG's tables and its first scan's header, the
// scan's data starting at `scan`: given no more than those, it asks for
// more. The lower quality alone wants no work buffer, and it a baseline
// JPEG's; of a progressive one nothing is told, and it is taken for good.
static bool jpeg_tables(image *self, size_t scan) {
  if (wuffs_base__image_decoder__set_quirk(self->decoder, WUFFS_BASE__QUIRK_QUALITY,
                                           WUFFS_BASE__QUIRK_QUALITY__VALUE__LOWER_QUALITY)
          .repr) {
    return false;
  }

  uint8_t pixel[4];
  wuffs_base__pixel_config one = {0};
  wuffs_base__pixel_config__set(&one, WUFFS_BASE__PIXEL_FORMAT__RGBA_NONPREMUL,
                                WUFFS_BASE__PIXEL_SUBSAMPLING__NONE, 1, 1);
  wuffs_base__pixel_buffer buffer;
  if (wuffs_base__pixel_buffer__set_from_slice(&buffer, &one,
                                               wuffs_base__make_slice_u8(pixel, sizeof pixel))
          .repr) {
    return false;
  }

  self->src.meta.wi = scan;
  self->src.meta.closed = false;
  const char *status =
      wuffs_base__image_decoder__decode_frame(self->decoder, &buffer, &self->src,
                                              WUFFS_BASE__PIXEL_BLEND__SRC,
                                              wuffs_base__empty_slice_u8(), NULL)
          .repr;
  return status == wuffs_base__suspension__short_read ||
         status == wuffs_base__error__bad_workbuf_length;
}

// The size swf2es_image_decode gives, its pixels not decoded. A file that
// is not there to its end is CORRUPT, as only decoding tells what it gives.
int swf2es_image_size(const uint8_t *data, size_t size, int format, uint64_t limit,
                      uint32_t *width, uint32_t *height) {
  image self;
  int status = image_begin(&self, data, size, format, limit);
  if (status != DONE) {
    return status;
  }

  if (format == FORMAT_JPEG) {
    size_t scan = jpeg_scan(data, size, true);
    if (!scan || !jpeg_tables(&self, scan)) {
      return CORRUPT;
    }
  } else if (format == FORMAT_GIF && !gif_frame(data, size)) {
    return CORRUPT;
  }

  *width = self.width;
  *height = self.height;
  return DONE;
}

int swf2es_image_decode(const uint8_t *data, size_t size, int format, uint64_t limit,
                        uint8_t **out, uint32_t *width, uint32_t *height) {
  image self;
  int status = image_begin(&self, data, size, format, limit);
  if (status != DONE) {
    return status;
  }

  uint32_t w = self.width;
  uint32_t h = self.height;
  wuffs_base__pixel_config__set(&self.config.pixcfg, WUFFS_BASE__PIXEL_FORMAT__RGBA_NONPREMUL,
                                WUFFS_BASE__PIXEL_SUBSAMPLING__NONE, w, h);
  size_t bytes = (size_t)w * h * 4;
  uint8_t *pixels = swf2es_image_alloc(bytes);
  if (!pixels) {
    return NO_MEMORY;
  }

  // Transparent black where a GIF's first frame leaves the screen
  // uncovered, and wherever else a decoder writes no pixel, so that no
  // image shows what the arena held before.
  memset(pixels, 0, bytes);

  wuffs_base__pixel_buffer buffer;
  if (wuffs_base__pixel_buffer__set_from_slice(&buffer, &self.config.pixcfg,
                                               wuffs_base__make_slice_u8(pixels, bytes))
          .repr) {
    return NO_MEMORY;
  }

  uint64_t work_size = wuffs_base__image_decoder__workbuf_len(self.decoder).max_incl;
  if (work_size > SIZE_MAX) {
    return NO_MEMORY;
  }

  uint8_t *work = work_size ? swf2es_image_alloc((size_t)work_size) : NULL;
  if (work_size && !work) {
    return NO_MEMORY;
  }

  if (wuffs_base__image_decoder__decode_frame(self.decoder, &buffer, &self.src,
                                              WUFFS_BASE__PIXEL_BLEND__SRC,
                                              wuffs_base__make_slice_u8(work, (size_t)work_size),
                                              NULL)
          .repr) {
    return CORRUPT;
  }

  *out = pixels;
  *width = w;
  *height = h;
  return DONE;
}
