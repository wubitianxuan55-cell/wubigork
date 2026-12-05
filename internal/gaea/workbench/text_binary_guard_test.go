package workbench

import (
	"bytes"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// The opening bytes of a PDF are printable, so the control-byte heuristic
// alone lets an editor save run over it; the magic table must refuse it.
func TestWriteTextRefusesBinaryTargets(t *testing.T) {
	pdf := "%PDF-1.7\n%\xe2\xe3\xcf\xd3\n1 0 obj\n<< /Type /Catalog >>\nendobj\n" +
		strings.Repeat("plain looking text\n", 200)
	cases := map[string][]byte{
		"document.pdf": []byte(pdf),
		"legacy.doc": append(
			[]byte{0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1},
			[]byte(strings.Repeat("x", 4096))...,
		),
		"archive.zip": append([]byte("PK\x03\x04"), make([]byte, 4096)...),
		"blob.bin":    bytes.Repeat([]byte{0x00, 0x01, 0x02}, 2048),
	}
	for name, body := range cases {
		t.Run(name, func(t *testing.T) {
			root := t.TempDir()
			if err := os.WriteFile(filepath.Join(root, name), body, 0o644); err != nil {
				t.Fatal(err)
			}
			if _, err := WriteText(root, name, "edited\n", 0); err == nil {
				t.Fatalf("expected the binary target to be refused")
			}
			after, err := os.ReadFile(filepath.Join(root, name))
			if err != nil {
				t.Fatal(err)
			}
			if !bytes.Equal(after, body) {
				t.Fatalf("binary file was modified by a refused save")
			}
		})
	}
}

func TestWriteTextStillSavesText(t *testing.T) {
	root := t.TempDir()
	const name = "note.txt"
	if err := os.WriteFile(filepath.Join(root, name), []byte("hello\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	if _, err := WriteText(root, name, "changed\n", 0); err != nil {
		t.Fatalf("text save refused: %v", err)
	}
	after, err := os.ReadFile(filepath.Join(root, name))
	if err != nil {
		t.Fatal(err)
	}
	if string(after) != "changed\n" {
		t.Fatalf("unexpected content %q", after)
	}
}

// The read side reports the same files as binary so the editor is never
// offered for them.
func TestReadReportsBinaryForTextLookingFormats(t *testing.T) {
	root := t.TempDir()
	const name = "document.pdf"
	body := []byte("%PDF-1.7\n" + strings.Repeat("plain looking text\n", 200))
	if err := os.WriteFile(filepath.Join(root, name), body, 0o644); err != nil {
		t.Fatal(err)
	}
	out, err := ReadText(root, name)
	if err != nil {
		t.Fatal(err)
	}
	if !out.Binary {
		t.Fatalf("expected binary=true for a PDF")
	}
}
