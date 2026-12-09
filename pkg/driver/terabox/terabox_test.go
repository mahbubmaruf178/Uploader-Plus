package terabox

import (
	"testing"
)

func TestExtractTeraboxJSToken(t *testing.T) {
	expected := "A1B2C3D4E5F60718293A4B5C6D7E8F90A1B2C3D4E5F60718293A4B5C6D7E8F90"
	encodedHTML := `<script>eval(decodeURIComponent("function%20fn%28a%29%7Bwindow.jsToken%20%3D%20a%7D%3Bfn%28%22` + expected + `%22%29"))</script>`
	if got := extractJSTokenFromHTML(encodedHTML); got != expected {
		t.Fatalf("expected %s, got %s", expected, got)
	}

	rawHTML := `<script>fn("` + expected + `")</script>`
	if got := extractJSTokenFromHTML(rawHTML); got != expected {
		t.Fatalf("expected %s, got %s", expected, got)
	}
}
