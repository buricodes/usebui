package panel

import (
	"encoding/json"
	"fmt"
	"slices"
	"strings"

	"server-bui/internal/models"
)

const (
	maxColumns        = 12
	maxTableRows      = 200
	maxChartLabels    = 120
	maxSeries         = 8
	maxSteps          = 20
	maxMetricCaptions = 3
)

func fitRow(row []string, width int) []string {
	fitted := make([]string, width)
	copy(fitted, row)
	return fitted
}

func fillTable(p *models.TablePart, material Material) error {
	if p.From == nil {
		return nil
	}
	if len(p.Rows) > 0 {
		return fmt.Errorf("use from or rows, not both")
	}
	view, err := material.query(*p.From)
	if err != nil {
		return err
	}
	p.Columns, p.Rows, p.From = view.columns, view.rows, nil
	if p.Caption == "" {
		p.Caption = view.caption
	}
	return nil
}

const minChartRows = 2

func fillChart(p *models.ChartPart, material Material) error {
	if p.From == nil {
		return nil
	}
	if len(p.Labels) > 0 || len(p.Series) > 0 {
		return fmt.Errorf("use from or labels and series, not both")
	}
	view, err := material.query(*p.From)
	if err != nil {
		return err
	}
	if len(view.columns) < 2 {
		return fmt.Errorf("from needs a label column and at least one number column")
	}
	grid, err := numberGrid(view)
	if err != nil {
		return err
	}
	rows, columns := grid.usable()
	if len(rows) == 0 || len(columns) == 0 {
		return fmt.Errorf("from has no complete numbers to chart")
	}
	p.Labels = make([]string, len(rows))
	for i, r := range rows {
		p.Labels[i] = view.rows[r][0]
	}
	p.Series = make([]models.ChartSeries, len(columns))
	for i, c := range columns {
		values := make([]float64, len(rows))
		for j, r := range rows {
			values[j] = grid.values[r][c]
		}
		p.Series[i] = models.ChartSeries{Name: view.columns[c+1], Values: values}
	}
	p.From = nil
	return nil
}

func checkTable(raw json.RawMessage, material Material) (any, error) {
	var p models.TablePart
	if err := decodeStrict(raw, &p); err != nil {
		return nil, err
	}
	if err := fillTable(&p, material); err != nil {
		return nil, err
	}
	if err := within("columns", len(p.Columns), 1, maxColumns); err != nil {
		return nil, err
	}
	if err := within("rows", len(p.Rows), 1, maxTableRows); err != nil {
		return nil, err
	}
	for i, row := range p.Rows {
		p.Rows[i] = fitRow(row, len(p.Columns))
	}
	return p, nil
}

func checkChart(raw json.RawMessage, material Material) (any, error) {
	var p models.ChartPart
	if err := decodeStrict(raw, &p); err != nil {
		return nil, err
	}
	if err := fillChart(&p, material); err != nil {
		return nil, err
	}
	if err := oneOf("chart", p.Chart, models.ChartKindBar, models.ChartKindLine); err != nil {
		return nil, err
	}
	if err := required("title", p.Title); err != nil {
		return nil, err
	}
	if err := within("labels", len(p.Labels), 1, maxChartLabels); err != nil {
		return nil, err
	}
	if err := within("series", len(p.Series), 1, maxSeries); err != nil {
		return nil, err
	}
	for i, series := range p.Series {
		if len(series.Values) != len(p.Labels) {
			return nil, fmt.Errorf("series[%d] has %d values for %d labels", i, len(series.Values), len(p.Labels))
		}
	}
	return p, nil
}

func checkMetric(raw json.RawMessage, _ Material) (any, error) {
	var p models.MetricPart
	if err := decodeStrict(raw, &p); err != nil {
		return nil, err
	}
	if err := required("label", p.Label); err != nil {
		return nil, err
	}
	if p.ProgressPercent != nil && (*p.ProgressPercent < 0 || *p.ProgressPercent > 100) {
		return nil, fmt.Errorf("progressPercent %v is outside 0 to 100", *p.ProgressPercent)
	}
	p.Caption = nonEmpty(p.Caption)
	if err := within("caption", len(p.Caption), 0, maxMetricCaptions); err != nil {
		return nil, err
	}
	if err := within("sparkline", len(p.Sparkline), 0, maxChartLabels); err != nil {
		return nil, err
	}
	return p, required("value", p.Value)
}

func checkSteps(raw json.RawMessage, _ Material) (any, error) {
	var p models.StepsPart
	if err := decodeStrict(raw, &p); err != nil {
		return nil, err
	}
	if err := within("items", len(p.Items), 1, maxSteps); err != nil {
		return nil, err
	}
	for i, step := range p.Items {
		if err := required(fmt.Sprintf("items[%d].name", i), step.Name); err != nil {
			return nil, err
		}
		if err := oneOf("status", step.Status, models.StepStatusDone, models.StepStatusActive, models.StepStatusPending); err != nil {
			return nil, err
		}
	}
	return p, nil
}

var gapCells = map[string]bool{"": true, "—": true, "–": true, "-": true, "n/a": true, "na": true, "unknown": true, "?": true, "none": true, "not listed": true}

func isGap(cell string) bool {
	return gapCells[strings.ToLower(strings.TrimSpace(cell))]
}

type chartGrid struct {
	values [][]float64
	gaps   [][]bool
}

func numberGrid(view tableView) (chartGrid, error) {
	columns := len(view.columns) - 1
	grid := chartGrid{values: make([][]float64, len(view.rows)), gaps: make([][]bool, len(view.rows))}
	for r, row := range view.rows {
		grid.values[r], grid.gaps[r] = make([]float64, columns), make([]bool, columns)
		for c := range columns {
			cell := row[c+1]
			if isGap(cell) {
				grid.gaps[r][c] = true
				continue
			}
			value, ok := ParseNumber(cell)
			if !ok {
				return grid, fmt.Errorf("%q in column %q is not a number", cell, view.columns[c+1])
			}
			grid.values[r][c] = value
		}
	}
	return grid, nil
}

func (g chartGrid) usable() (rows, columns []int) {
	columnCount := 0
	if len(g.gaps) > 0 {
		columnCount = len(g.gaps[0])
	}
	all := make([]int, columnCount)
	for c := range all {
		all[c] = c
	}
	for r, gaps := range g.gaps {
		if !slices.Contains(gaps, true) {
			rows = append(rows, r)
		}
	}
	if len(rows) >= minChartRows || len(rows) == len(g.gaps) {
		return rows, all
	}
	for c := range all {
		if !slices.ContainsFunc(g.gaps, func(gaps []bool) bool { return gaps[c] }) {
			columns = append(columns, c)
		}
	}
	return seq(len(g.gaps)), columns
}

func seq(n int) []int {
	out := make([]int, n)
	for i := range out {
		out[i] = i
	}
	return out
}
