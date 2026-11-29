package models

import (
	"strings"
	"testing"
)

func pageWith(nodes int) BrowserContext {
	tree := ContextNode{Role: "root"}
	for range nodes {
		tree.Children = append(tree.Children, ContextNode{Role: "button", Name: "Buy"})
	}
	return BrowserContext{PrimaryContent: strings.Repeat("a", 1000), Tree: tree}
}

func TestShrinkingHalvesThePageAndLeavesTheOriginalAlone(t *testing.T) {
	page := pageWith(99)
	small := ShrinkContext(page)
	if len(small.PrimaryContent) != 500 || len(small.Tree.Children) != 49 {
		t.Fatalf("got %d chars and %d nodes", len(small.PrimaryContent), len(small.Tree.Children))
	}
	if len(page.Tree.Children) != 99 || len(page.PrimaryContent) != 1000 {
		t.Fatal("the original page changed")
	}
}
