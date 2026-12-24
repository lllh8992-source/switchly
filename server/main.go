package main

import (
	"embed"
	"log"

	"switchly/internal/app"
	"switchly/internal/engine"

	"github.com/wailsapp/wails/v3/pkg/application"
)

//go:embed all:frontend/dist
var assets embed.FS

func main() {
	eng, err := engine.New()
	if err != nil {
		log.Fatalf("switchly: cannot start engine: %v", err)
	}

	a := application.New(application.Options{
		Name:        "Switchly",
		Description: "Switch between accounts instantly",
		Services: []application.Service{
			application.NewService(app.NewService(eng)),
		},
		Assets: application.AssetOptions{
			Handler: application.AssetFileServerFS(assets),
		},
		// only one Switchly at a time, so two windows can never swap files together
		SingleInstance: &application.SingleInstanceOptions{
			UniqueID: "app.switchly.desktop",
		},
	})

	a.Window.NewWithOptions(application.WebviewWindowOptions{
		Name:             "main",
		Title:            "Switchly",
		Width:            1180,
		Height:           760,
		MinWidth:         860,
		MinHeight:        560,
		BackgroundColour: application.NewRGB(5, 7, 13),
		URL:              "/",
	})

	if err := a.Run(); err != nil {
		log.Fatal(err)
	}
}
