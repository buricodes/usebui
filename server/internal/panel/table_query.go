package panel

import (
	"fmt"
	"regexp"
	"sort"
	"strconv"
	"strings"

	"server-bui/internal/models"
)

var leadingNumber = regexp.MustCompile(`^[-+]?\d+(?:\.\d+)?`)

type tableView struct {
	caption string
	columns []string
	rows    [][]string
}

func ParseNumber(cell string) (float64, bool) {
	clean := strings.NewReplacer(",", "", "£", "", "$", "", "€", "", "¥", "", " ", "").Replace(strings.TrimSpace(cell))
	match := leadingNumber.FindString(clean)
	if match == "" {
		return 0, false
	}
	value, err := strconv.ParseFloat(match, 64)
	if err != nil {
		return 0, false
	}
	if strings.EqualFold(clean[len(match):], "k") {
		value *= 1000
	}
	return value, true
}

func columnIndex(columns []string, name string) (int, error) {
	for i, column := range columns {
		if strings.EqualFold(strings.TrimSpace(column), strings.TrimSpace(name)) {
			return i, nil
		}
	}
	return 0, fmt.Errorf("no column %q", name)
}

func compareNumbers(cell, value string, wantAbove bool) bool {
	a, okA := ParseNumber(cell)
	b, okB := ParseNumber(value)
	if !okA || !okB {
		return false
	}
	if wantAbove {
		return a > b
	}
	return a < b
}

var filterOps = map[models.TableFilterOp]func(cell, value string) bool{
	models.TableFilterOpEquals: func(cell, value string) bool {
		return strings.EqualFold(strings.TrimSpace(cell), strings.TrimSpace(value))
	},
	models.TableFilterOpContains: func(cell, value string) bool {
		return strings.Contains(strings.ToLower(cell), strings.ToLower(value))
	},
	models.TableFilterOpAbove: func(cell, value string) bool { return compareNumbers(cell, value, true) },
	models.TableFilterOpBelow: func(cell, value string) bool { return compareNumbers(cell, value, false) },
}

func cellAt(row []string, index int) string {
	if index < len(row) {
		return row[index]
	}
	return ""
}

func filterRows(table models.PageTable, filters []models.TableFilter) ([][]string, error) {
	rows := table.Rows
	for _, filter := range filters {
		index, err := columnIndex(table.Columns, filter.Column)
		if err != nil {
			return nil, err
		}
		match, ok := filterOps[filter.Op]
		if !ok {
			return nil, fmt.Errorf("unknown filter op %q", filter.Op)
		}
		kept := make([][]string, 0, len(rows))
		for _, row := range rows {
			if match(cellAt(row, index), filter.Value) {
				kept = append(kept, row)
			}
		}
		rows = kept
	}
	return rows, nil
}

func allNumbers(rows [][]string, index int) bool {
	for _, row := range rows {
		if _, ok := ParseNumber(cellAt(row, index)); !ok {
			return false
		}
	}
	return true
}

func sortRows(rows [][]string, index int, descending bool) {
	numeric := allNumbers(rows, index)
	less := func(a, b string) bool {
		if numeric {
			x, _ := ParseNumber(a)
			y, _ := ParseNumber(b)
			return x < y
		}
		return strings.ToLower(a) < strings.ToLower(b)
	}
	sort.SliceStable(rows, func(i, j int) bool {
		a, b := cellAt(rows[i], index), cellAt(rows[j], index)
		if descending {
			return less(b, a)
		}
		return less(a, b)
	})
}

func pickColumns(table models.PageTable, names []string) ([]int, error) {
	if len(names) == 0 {
		indexes := make([]int, len(table.Columns))
		for i := range indexes {
			indexes[i] = i
		}
		return indexes, nil
	}
	indexes := make([]int, len(names))
	for i, name := range names {
		index, err := columnIndex(table.Columns, name)
		if err != nil {
			return nil, err
		}
		indexes[i] = index
	}
	return indexes, nil
}

func project(table models.PageTable, rows [][]string, indexes []int) tableView {
	view := tableView{caption: table.Caption, columns: make([]string, len(indexes)), rows: make([][]string, len(rows))}
	for i, index := range indexes {
		view.columns[i] = table.Columns[index]
	}
	for r, row := range rows {
		view.rows[r] = make([]string, len(indexes))
		for i, index := range indexes {
			view.rows[r][i] = cellAt(row, index)
		}
	}
	return view
}

func orderRows(table models.PageTable, rows [][]string, query models.TableQuery) ([][]string, error) {
	rows = append([][]string(nil), rows...)
	if query.SortBy != "" {
		index, err := columnIndex(table.Columns, query.SortBy)
		if err != nil {
			return nil, err
		}
		sortRows(rows, index, query.Descending)
	}
	if query.Limit > 0 && query.Limit < len(rows) {
		rows = rows[:query.Limit]
	}
	return rows, nil
}

func (m Material) query(query models.TableQuery) (tableView, error) {
	table, ok := m.Table(query.Table)
	if !ok {
		return tableView{}, fmt.Errorf("no page table %q", query.Table)
	}
	indexes, err := pickColumns(table, query.Columns)
	if err != nil {
		return tableView{}, err
	}
	rows, err := filterRows(table, query.Where)
	if err == nil {
		rows, err = orderRows(table, rows, query)
	}
	if err != nil {
		return tableView{}, err
	}
	return project(table, rows, indexes), nil
}
