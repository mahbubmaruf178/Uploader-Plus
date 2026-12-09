package events

import (
	"sync"
	"testing"
	"time"
)

func TestBusPublishSubscribe(t *testing.T) {
	bus := NewBus()

	var wg sync.WaitGroup
	wg.Add(1)

	var received Event
	bus.Subscribe(EventTaskCreated, func(e Event) {
		received = e
		wg.Done()
	})

	testTask := &Task{
		ID:   "task_123",
		Name: "test.zip",
	}

	bus.Publish(Event{
		Type: EventTaskCreated,
		Task: testTask,
	})

	done := make(chan struct{})
	go func() {
		wg.Wait()
		close(done)
	}()

	select {
	case <-done:
		if received.Task == nil || received.Task.ID != "task_123" {
			t.Fatalf("unexpected event task payload: %+v", received.Task)
		}
	case <-time.After(2 * time.Second):
		t.Fatal("timed out waiting for event bus callback")
	}
}
