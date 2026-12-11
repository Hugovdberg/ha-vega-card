# ADR-004: Vega integration and rendering lifecycle

**Date:** 2026-12-11
**Status:** Proposed

## Context

_ha-vega-card_ embeds Vega-Lite visualizations in Home Assistant Lovelace dashboards.

The card must coordinate several responsibilities:

- Integrating with the Home Assistant custom card lifecycle.
- Managing configuration changes and Home Assistant state updates.
- Determining and monitoring the available rendering dimensions.
- Retrieving and updating datasets through DataManager.
- Initializing, updating, and disposing of Vega visualizations.

The initial implementation handles most of these responsibilities directly within the main card class.

While this approach has proven functional, it introduces dependencies between Home Assistant lifecycle management, DOM operations, asynchronous data updates, and Vega rendering.

These dependencies make the rendering lifecycle difficult to understand and test independently.

The data retrieval and configuration layers have already been separated into testable components. A similar separation is desirable for Vega rendering.

The architecture should also preserve the flexibility of Vega-Lite specifications, including inline data, named datasets, interactive parameters, and different visualization compositions.

## Options considered

### 1. Keep all rendering responsibilities in the card class

Continue managing Vega initialization, updates, and cleanup directly within the Home Assistant custom card.

**Advantages:**

- Minimal additional abstraction.
- All lifecycle operations remain in one place.
- No refactoring required.

**Disadvantages:**

- The card class continues to accumulate responsibilities.
- Rendering behavior remains tightly coupled to Home Assistant.
- Unit testing requires extensive mocking of DOM and Vega functionality.
- Asynchronous rendering behavior becomes increasingly difficult to maintain.

### 2. Extract the entire rendering lifecycle into a separate component

Move Vega rendering, container management, dimension observation, and asynchronous coordination into a dedicated rendering component.

**Advantages:**

- Strong separation between the card and visualization.
- Rendering logic can be developed independently.
- The main card class becomes relatively small.

**Disadvantages:**

- Introduces additional coordination between components.
- Duplicates or abstracts functionality already provided by the Home Assistant card lifecycle.
- Risks creating an unnecessarily complex rendering framework.

### 3. Separate Vega rendering from card and layout management

Keep Home Assistant integration, container management, and dimension observation within the card class.

Extract Vega-specific operations into a dedicated renderer responsible for initializing, updating, and disposing of Vega views.

Use a separate, pure function to construct the Vega specification.

**Advantages:**

- Clear separation of responsibilities.
- Vega-specific behavior can be tested independently.
- The card remains responsible for its own lifecycle and available dimensions.
- Avoids introducing an unnecessary layout abstraction.
- Supports incremental refactoring of the existing implementation.

**Disadvantages:**

- Requires coordination between the card and renderer.
- Asynchronous operations must be carefully managed across component boundaries.
- Some lifecycle behavior still requires integration testing.

## Decision

**Option 3 is proposed.**

The rendering architecture will distinguish between four components.

### 1. HaVegaCard: lifecycle and coordination

The main card class is responsible for integrating with Home Assistant and coordinating the other components.

Its responsibilities include:

- Handling Home Assistant custom card lifecycle callbacks.
- Receiving and applying configuration changes.
- Receiving Home Assistant state updates.
- Coordinating data updates through DataManager.
- Creating and managing the card's DOM container.
- Determining and observing the available rendering dimensions.
- Deciding when a Vega visualization must be initialized, updated, or replaced.

The card determines **when rendering operations are required**, but delegates their execution to the renderer.

### 2. DataManager: data lifecycle

DataManager remains responsible for:

- Managing Home Assistant data sources.
- Storing datasets.
- Tracking stale history.
- Scheduling history refreshes.
- Coordinating synchronous and asynchronous data updates.
- Preventing obsolete asynchronous results from replacing current data.

DataManager does not interact directly with Vega or the DOM.

The card coordinates the transfer of updated datasets from DataManager to the renderer.

### 3. buildVegaSpec(): specification preparation

A pure function in `src/rendering/specs.js` prepares the Vega-Lite specification for rendering.

Its responsibilities include:

- Creating an independent, mutable copy of the user-provided specification.
- Combining user-defined named datasets with datasets supplied by DataManager.
- Applying rendering dimensions where supported by the specification type.
- Applying the necessary sizing configuration.

The function must not modify the original configuration.

User-provided Vega-Lite properties should be preserved unless modification is necessary for integration with the card.

In particular, inline data, named datasets, interactive parameters, and layer-specific configuration must remain supported.

The function does not access Home Assistant, the DOM, or the Vega runtime.

### 4. VegaRenderer: Vega view lifecycle

A dedicated renderer in `src/rendering/renderer.js` manages the Vega runtime.

Its responsibilities include:

- Initializing Vega views.
- Applying incremental dataset updates.
- Replacing views when a full reinitialization is required.
- Disposing of obsolete views.
- Managing the execution of Vega-specific asynchronous operations.

The renderer receives the prepared specification, rendering container, and dataset updates.

It does not depend on Home Assistant, DataManager, or the card configuration model.

The renderer is responsible for **how Vega operations are executed**, while the card determines when they are needed.

### Asynchronous rendering

Rendering operations may overlap with configuration changes, data updates, resizing, or card disconnection.

The architecture must prevent obsolete operations from modifying or replacing the current visualization.

The intended separation is:

- **HaVegaCard** determines whether an operation remains relevant to the current card configuration and lifecycle.
- **VegaRenderer** ensures that operations on Vega views are executed safely and that obsolete views are disposed of.

The precise ownership of render queues, generation identifiers, and cancellation mechanisms will be determined during implementation.

The implementation should avoid duplicating concurrency controls across components.

## Rationale

The primary responsibility of _ha-vega-card_ is to provide a lightweight bridge between Home Assistant and Vega-Lite.

The architecture should reflect the boundaries between these systems.

Home Assistant determines the card lifecycle and available dashboard space.

DataManager provides the datasets required by the visualization.

Vega-Lite determines the internal structure, layout, and behavior of the visualization.

VegaRenderer manages the Vega runtime.

Separating these responsibilities reduces coupling and makes individual components easier to understand, maintain, and test.

The separation also supports the principle established in ADR-001: the card should avoid reimplementing functionality already provided by Home Assistant or Vega.

In particular, the card should not implement its own visualization layout engine.

It should provide Vega with the available rendering space while respecting the sizing capabilities and limitations of different Vega-Lite specification types.

The architecture should remain sufficiently flexible to support different Vega-Lite visualizations without introducing visualization-specific logic into the card.

## Consequences

### Positive consequences

- The main card class becomes primarily responsible for Home Assistant integration and coordination.
- Vega initialization and updates can be tested independently of the card lifecycle.
- Card lifecycle tests can use a mocked renderer.
- Vega-specific changes are isolated from data retrieval and configuration management.
- The architecture supports both Home Assistant datasets and standalone Vega-Lite specifications.
- Rendering behavior can evolve without requiring extensive changes to the card class.

### Trade-offs

- An additional component introduces coordination between the card and renderer.
- Some integration tests remain necessary to verify the complete lifecycle.
- Asynchronous operations require clearly defined ownership and cleanup behavior.
- The refactoring introduces temporary complexity while responsibilities are moved between components.

### Implementation considerations

The refactoring should be performed incrementally, preserving existing functionality at each step.

The initial implementation should:

1. Introduce a dedicated VegaRenderer.
2. Move Vega initialization and view ownership out of the card class.
3. Move incremental dataset updates into the renderer.
4. Move Vega view cleanup into the renderer.
5. Review and consolidate asynchronous rendering coordination.
6. Add focused tests for the renderer and card lifecycle.

Existing behavior should remain unchanged unless a specific defect or architectural limitation justifies a modification.

### Limitations

The renderer is not expected to compensate for all Vega-Lite layout limitations.

In particular, responsive sizing of complex compositions such as `facet`, `concat`, and `repeat` may require explicit configuration by the user.

The card should respect these limitations rather than introducing its own layout engine.

Support for additional visualization types should be evaluated based on actual use cases and compatibility with Vega-Lite.
