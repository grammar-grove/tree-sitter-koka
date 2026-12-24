#include "tree_sitter/alloc.h"
#include "tree_sitter/parser.h"

#include <string.h>

// Koka's layout rule (compiler: src/Syntax/Layout.hs) inserts `{`, `}` and `;`
// from the column of the first token on each line. Comments are invisible to it,
// so the scanner also lexes comments and only takes a layout decision at the
// next real token. ~keep

enum TokenType {
  OPEN_BRACE,
  CLOSE_BRACE,
  SEMI,
  RAW_STRING,
  END_CONTINUATION,
  LINE_COMMENT,
  BLOCK_COMMENT,
  STRING_CONTENT,
  ERROR_SENTINEL,
};

#define EXPLICIT_BIT 0x8000u
#define COLUMN_MASK 0x7fffu
#define HEADER_SIZE 2u
#define MAX_DEPTH                                                              \
  ((TREE_SITTER_SERIALIZATION_BUFFER_SIZE - HEADER_SIZE) / sizeof(uint16_t))

typedef struct {
  uint16_t depth;
  // Layout columns (zero based); EXPLICIT_BIT marks a `{` written in the source.
  uint16_t layouts[MAX_DEPTH];
} Scanner;

static inline void advance(TSLexer *lexer) { lexer->advance(lexer, false); }

static inline void skip(TSLexer *lexer) { lexer->advance(lexer, true); }

static uint16_t top_column(const Scanner *s) {
  return s->depth ? s->layouts[s->depth - 1] & COLUMN_MASK : 0;
}

static bool top_is_explicit(const Scanner *s) {
  return s->depth && (s->layouts[s->depth - 1] & EXPLICIT_BIT);
}

static bool push_layout(Scanner *s, uint32_t column, bool is_explicit) {
  if (s->depth >= MAX_DEPTH) {
    return false;
  }
  if (column > COLUMN_MASK) {
    column = COLUMN_MASK;
  }
  s->layouts[s->depth++] = (uint16_t)(column | (is_explicit ? EXPLICIT_BIT : 0));
  return true;
}

static void pop_layout(Scanner *s) {
  if (s->depth) {
    s->depth--;
  }
}

static bool is_word(int32_t c) {
  return (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') ||
         (c >= '0' && c <= '9') || c == '_' || c == '-' || c == '@' || c == '\'';
}

static bool is_symbol(int32_t c) {
  return c > 0 && c < 128 && strchr("$%&*+~!\\^#=.:-|<>/", (int)c) != NULL;
}

// Whether the token at the lookahead continues the previous line. Advances the
// lexer, so the caller must have marked the token end already.
static bool starts_continuation(TSLexer *lexer) {
  int32_t c = lexer->lookahead;
  switch (c) {
  case ')':
  case ']':
  case ',':
  case '{':
  case '}':
    return true;
  case 't':
  case 'e': {
    char word[5] = {0};
    unsigned length = 0;
    while (length < 4 && lexer->lookahead >= 'a' && lexer->lookahead <= 'z') {
      word[length++] = (char)lexer->lookahead;
      advance(lexer);
    }
    if (is_word(lexer->lookahead) || lexer->lookahead == '/') {
      return false;
    }
    return !strcmp(word, "then") || !strcmp(word, "else") ||
           !strcmp(word, "elif");
  }
  default:
    break;
  }
  if (!is_symbol(c)) {
    return false;
  }
  advance(lexer);
  int32_t next = lexer->lookahead;
  switch (c) {
  case '<': // `<` alone (also the first `<` of `<<`) and `<-` are not operators
    if (next == '-') {
      advance(lexer);
      return is_symbol(lexer->lookahead);
    }
    return next != '<' && next != '>' && next != '|' && is_symbol(next);
  case '!':
  case '~': // prefix operators
    return is_symbol(next);
  case '-': // a negative number literal
    return next < '0' || next > '9';
  default:
    return true;
  }
}

static bool scan_block_comment(TSLexer *lexer) {
  // The leading "/*" has been consumed.
  unsigned nesting = 1;
  while (!lexer->eof(lexer)) {
    int32_t c = lexer->lookahead;
    advance(lexer);
    if (c == '*' && lexer->lookahead == '/') {
      advance(lexer);
      if (--nesting == 0) {
        return true;
      }
    } else if (c == '/' && lexer->lookahead == '*') {
      advance(lexer);
      nesting++;
    }
  }
  return false;
}

// Lexes a comment whose first `/` has been consumed. The layout decision waits
// for the line break that follows the comment. The compiler rejects a comment in
// the indentation of a code line, so no line break needs remembering.
static bool scan_comment(TSLexer *lexer) {
  if (lexer->lookahead == '/') {
    while (!lexer->eof(lexer) && lexer->lookahead != '\n') {
      advance(lexer);
    }
    lexer->mark_end(lexer);
    lexer->result_symbol = LINE_COMMENT;
    return true;
  }
  if (lexer->lookahead != '*') {
    return false;
  }
  advance(lexer);
  if (!scan_block_comment(lexer)) {
    return false;
  }
  lexer->mark_end(lexer);
  lexer->result_symbol = BLOCK_COMMENT;
  return true;
}

// The column of the first token after the lookahead position, which sets the
// layout column of a `{` written in the source.
static uint32_t next_token_column(TSLexer *lexer) {
  for (;;) {
    int32_t c = lexer->lookahead;
    if (c == ' ' || c == '\t' || c == '\r' || c == '\n') {
      advance(lexer);
      continue;
    }
    if (c != '/') {
      break;
    }
    uint32_t column = lexer->get_column(lexer);
    advance(lexer);
    if (lexer->lookahead == '/') {
      while (!lexer->eof(lexer) && lexer->lookahead != '\n') {
        advance(lexer);
      }
    } else if (lexer->lookahead == '*') {
      advance(lexer);
      scan_block_comment(lexer);
    } else {
      return column;
    }
  }
  return lexer->get_column(lexer);
}

static bool scan_raw_string(TSLexer *lexer) {
  advance(lexer);
  unsigned pounds = 0;
  while (lexer->lookahead == '#') {
    pounds++;
    advance(lexer);
  }
  if (lexer->lookahead != '"') {
    return false;
  }
  advance(lexer);
  while (!lexer->eof(lexer)) {
    int32_t c = lexer->lookahead;
    advance(lexer);
    if (c != '"') {
      continue;
    }
    unsigned seen = 0;
    while (seen < pounds && lexer->lookahead == '#') {
      seen++;
      advance(lexer);
    }
    if (seen == pounds) {
      lexer->mark_end(lexer);
      lexer->result_symbol = RAW_STRING;
      return true;
    }
  }
  return false;
}

// The layout tokens owed at a line break are recomputed on every call: closing
// braces are placed right after the previous token and leave the line break in
// place, the semicolon or opening brace that may follow is placed in front of
// the next token and so consumes it.
static bool scan(Scanner *s, TSLexer *lexer, const bool *valid) {
  lexer->mark_end(lexer);

  // Inside a string `//` and line breaks are text, so nothing else is matched.
  if (valid[STRING_CONTENT] && !valid[ERROR_SENTINEL]) {
    bool content = false;
    while (!lexer->eof(lexer) && lexer->lookahead != '"' &&
           lexer->lookahead != '\\') {
      advance(lexer);
      content = true;
    }
    lexer->mark_end(lexer);
    lexer->result_symbol = STRING_CONTENT;
    return content;
  }

  bool newline = false;
  while (lexer->lookahead == ' ' || lexer->lookahead == '\t' ||
         lexer->lookahead == '\r' || lexer->lookahead == '\n') {
    if (lexer->lookahead == '\n') {
      newline = true;
    }
    skip(lexer);
  }

  if (lexer->lookahead == '/') {
    advance(lexer);
    // A `/` operator continues the line: no layout token.
    return scan_comment(lexer);
  }

  if (lexer->eof(lexer)) {
    if (valid[CLOSE_BRACE] && s->depth && !top_is_explicit(s)) {
      pop_layout(s);
      lexer->result_symbol = CLOSE_BRACE;
      return true;
    }
    return false;
  }

  // `#line` directives are comments to the compiler.
  if (lexer->lookahead == '#' && lexer->get_column(lexer) == 0) {
    while (!lexer->eof(lexer) && lexer->lookahead != '\n') {
      advance(lexer);
    }
    lexer->mark_end(lexer);
    lexer->result_symbol = LINE_COMMENT;
    return true;
  }

  if (valid[ERROR_SENTINEL]) {
    return false;
  }

  uint32_t column = lexer->get_column(lexer);
  int32_t first = lexer->lookahead;

  if (newline) {
    if (s->depth && column < top_column(s) &&
        !(first == '}' && top_is_explicit(s))) {
      if (!valid[CLOSE_BRACE]) {
        return false;
      }
      pop_layout(s);
      lexer->result_symbol = CLOSE_BRACE;
      return true;
    }

    uint16_t enclosing = top_column(s);
    lexer->mark_end(lexer);
    bool continuation = starts_continuation(lexer) || valid[END_CONTINUATION];
    if (!continuation) {
      if (column == enclosing && valid[SEMI]) {
        lexer->result_symbol = SEMI;
        return true;
      }
      if (column > enclosing && valid[OPEN_BRACE] &&
          push_layout(s, column, false)) {
        lexer->result_symbol = OPEN_BRACE;
        return true;
      }
    }
    // The continuation test never advances over `{`, `}` or `r`, so only they
    // can still be matched below.
    if (first != '{' && first != '}' && first != 'r') {
      return false;
    }
  }

  switch (first) {
  case '{':
    if (!valid[OPEN_BRACE] || s->depth >= MAX_DEPTH) {
      return false;
    }
    advance(lexer);
    lexer->mark_end(lexer);
    push_layout(s, next_token_column(lexer), true);
    lexer->result_symbol = OPEN_BRACE;
    return true;

  case '}':
    if (!valid[CLOSE_BRACE]) {
      return false;
    }
    // As in the compiler, `}` ends the innermost block, implicit or not.
    advance(lexer);
    lexer->mark_end(lexer);
    pop_layout(s);
    lexer->result_symbol = CLOSE_BRACE;
    return true;

  case ';':
    if (!valid[SEMI]) {
      return false;
    }
    advance(lexer);
    lexer->mark_end(lexer);
    lexer->result_symbol = SEMI;
    return true;

  case 'r':
    return valid[RAW_STRING] && scan_raw_string(lexer);

  default:
    return false;
  }
}

void *tree_sitter_koka_external_scanner_create(void) {
  return ts_calloc(1, sizeof(Scanner));
}

void tree_sitter_koka_external_scanner_destroy(void *payload) {
  ts_free(payload);
}

unsigned tree_sitter_koka_external_scanner_serialize(void *payload,
                                                     char *buffer) {
  Scanner *s = payload;
  uint8_t header[HEADER_SIZE] = {
      (uint8_t)(s->depth & 0xff),
      (uint8_t)(s->depth >> 8),
  };
  memcpy(buffer, header, HEADER_SIZE);
  size_t size = s->depth * sizeof(uint16_t);
  if (size) {
    memcpy(buffer + HEADER_SIZE, s->layouts, size);
  }
  return (unsigned)(HEADER_SIZE + size);
}

void tree_sitter_koka_external_scanner_deserialize(void *payload,
                                                   const char *buffer,
                                                   unsigned length) {
  Scanner *s = payload;
  memset(s, 0, sizeof(Scanner));
  if (length < HEADER_SIZE) {
    return;
  }
  const uint8_t *header = (const uint8_t *)buffer;
  uint16_t depth = (uint16_t)(header[0] | (header[1] << 8));
  if (depth > MAX_DEPTH || HEADER_SIZE + depth * sizeof(uint16_t) > length) {
    return;
  }
  s->depth = depth;
  memcpy(s->layouts, buffer + HEADER_SIZE, depth * sizeof(uint16_t));
}

bool tree_sitter_koka_external_scanner_scan(void *payload, TSLexer *lexer,
                                            const bool *valid_symbols) {
  return scan(payload, lexer, valid_symbols);
}
