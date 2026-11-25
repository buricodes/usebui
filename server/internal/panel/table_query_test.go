package panel

import (
	"encoding/json"
	"testing"

	"server-bui/internal/models"
)

func queryMaterial() Material {
	return NewMaterial(models.PageRead{Tables: []models.PageTable{{
		Caption: "Laptops",
		Columns: []string{"Model", "Price", "Weight", "Stock"},
		Rows: [][]string{
			{"Aero 14", "£1,149", "1.09 kg", "In stock"},
			{"Volt 13", "£899", "1.25 kg", "In stock"},
			{"Studio 15", "£1,499", "1.38 kg", "Pre order"},
		},
	}}})
}

func checked(t *testing.T, line string) map[string]any {
	t.Helper()
	normalized, _, err := Check(line, queryMaterial())
	if err != nil {
		t.Fatalf("check failed: %v", err)
	}
	var out map[string]any
	if err := json.Unmarshal(normalized, &out); err != nil {
		t.Fatal(err)
	}
	if _, has := out["from"]; has {
		t.Fatalf("from leaked to the client: %v", out)
	}
	return out
}

func TestParseNumber(t *testing.T) {
	cases := map[string]float64{"£1,149": 1149, "1.09 kg": 1.09, "12%": 12, "17.5k": 17500, "-3": -3}
	for cell, want := range cases {
		if got, ok := ParseNumber(cell); !ok || got != want {
			t.Errorf("ParseNumber(%q) = %v, %v; want %v", cell, got, ok, want)
		}
	}
	if _, ok := ParseNumber("In stock"); ok {
		t.Error("words parsed as a number")
	}
}

func TestTableFromPageFiltersSortsAndPicksColumns(t *testing.T) {
	out := checked(t, `{"kind":"table","from":{"table":"t1","columns":["Model","Price"],"where":[{"column":"Stock","op":"equals","value":"in stock"}],"sortBy":"Price"}}`)
	rows := out["rows"].([]any)
	if len(rows) != 2 || rows[0].([]any)[0] != "Volt 13" || out["caption"] != "Laptops" {
		t.Fatalf("unexpected table: %v", out)
	}
	if len(out["columns"].([]any)) != 2 {
		t.Fatalf("columns not picked: %v", out["columns"])
	}
}

func TestChartFromPageTable(t *testing.T) {
	out := checked(t, `{"kind":"chart","chart":"bar","title":"Price","from":{"table":"t1","columns":["Model","Price"],"where":[{"column":"Price","op":"below","value":"1,200"}]}}`)
	series := out["series"].([]any)[0].(map[string]any)
	values := series["values"].([]any)
	if len(values) != 2 || values[0] != 1149.0 || series["name"] != "Price" {
		t.Fatalf("unexpected chart: %v", out)
	}
}

func TestQueryRejectsBadReferences(t *testing.T) {
	bad := []string{
		`{"kind":"table","from":{"table":"t9"}}`,
		`{"kind":"table","from":{"table":"t1","columns":["Colour"]}}`,
		`{"kind":"table","from":{"table":"t1"},"columns":["A"],"rows":[["x"]]}`,
		`{"kind":"chart","chart":"bar","title":"T","from":{"table":"t1","columns":["Model","Stock"]}}`,
	}
	for _, line := range bad {
		if _, _, err := Check(line, queryMaterial()); err == nil {
			t.Errorf("accepted %s", line)
		}
	}
}

func gapMaterial() Material {
	return NewMaterial(models.PageRead{Tables: []models.PageTable{{
		Caption: "Desks",
		Columns: []string{"Desk", "Now", "List"},
		Rows: [][]string{
			{"E7", "£449", "£520"},
			{"Two", "£380", "—"},
			{"Three", "£320", "£400"},
		},
	}}})
}

func TestChartSkipsARowWithAGap(t *testing.T) {
	normalized, _, err := Check(`{"kind":"chart","chart":"bar","title":"Price","from":{"table":"t1"}}`, gapMaterial())
	if err != nil {
		t.Fatalf("gap dropped the chart: %v", err)
	}
	var out models.ChartPart
	if err := json.Unmarshal(normalized, &out); err != nil {
		t.Fatal(err)
	}
	if len(out.Labels) != 2 || out.Labels[1] != "Three" || len(out.Series) != 2 {
		t.Fatalf("want E7 and Three with both series, got %v %v", out.Labels, out.Series)
	}
}

func TestChartDropsAGappyColumnWhenTooFewRowsAreComplete(t *testing.T) {
	material := NewMaterial(models.PageRead{Tables: []models.PageTable{{
		Columns: []string{"Desk", "Now", "List"},
		Rows:    [][]string{{"E7", "£449", "n/a"}, {"Two", "£380", "—"}, {"Three", "£320", "£400"}},
	}}})
	normalized, _, err := Check(`{"kind":"chart","chart":"bar","title":"Price","from":{"table":"t1"}}`, material)
	if err != nil {
		t.Fatalf("chart dropped: %v", err)
	}
	var out models.ChartPart
	if err := json.Unmarshal(normalized, &out); err != nil {
		t.Fatal(err)
	}
	if len(out.Labels) != 3 || len(out.Series) != 1 || out.Series[0].Name != "Now" {
		t.Fatalf("want all desks with only Now, got %v %v", out.Labels, out.Series)
	}
}
