import React from 'react';
import Wirer from '../../Wirer';
import type { FunctionDefinition, Param } from '../../functions';
import { NameField, VariableList } from './VariablesPanel';

const typeLabels = { number: 'Number', text: 'Text', boolean: 'True or false', list: 'List', object: 'Object', unknown: 'Anything' };

type ParamListProps = { label: string, params: Param[], onChange: (params: Partial<Param>[]) => void };

const ParamList = ({ label, params, onChange }: ParamListProps) => {
  const name = label.toLowerCase();
  const update = (id: string, changes: Partial<Param>) =>
    onChange(params.map(param => param.id === id ? { ...param, ...changes } : param));

  return (
    <section>
      <h3>{label}s</h3>
      <ul>
        {params.map(param => (
          <li key={param.id} className="wirer-variable-row">
            <NameField
              name={param.name}
              label={`Name of ${name}`}
              onRename={typed => {
                const name = typed.trim() || param.name;
                update(param.id, { name });
                return name;
              }}
            />
            <select
              className="wirer-input"
              aria-label={`Type of ${param.name}`}
              value={param.types.length === 1 ? param.types[0] : 'unknown'}
              onChange={event => update(param.id, { types: [event.target.value], dataType: undefined })}
            >
              {Object.entries(typeLabels).map(([type, label]) => (
                <option key={type} value={type}>{type === 'object' && param.dataType ? param.dataType : label}</option>
              ))}
            </select>
            <button
              type="button"
              className="wirer-node-delete"
              aria-label={`Delete ${param.name}`}
              onClick={() => onChange(params.filter(({ id }) => id !== param.id))}
            >×</button>
          </li>
        ))}
      </ul>
      <button type="button" className="wirer-row-add" onClick={() => onChange([...params, {}])}>Add {name}</button>
    </section>
  );
};

/** Whether to ask for the name, once. */
function useUnnamed (canvas: Wirer, id: string) {
  const isUnnamed = canvas.unnamedId === id;
  React.useEffect(() => { if (isUnnamed) canvas.unnamedId = undefined; }, [canvas, isUnnamed]);
  return isUnnamed;
}

const FunctionName = ({ canvas, definition: { id, name }, autoFocus }: { canvas: Wirer, definition: FunctionDefinition, autoFocus: boolean }) => (
  <div className="wirer-function-name">
    <NameField
      name={name}
      label="Name of the function"
      autoFocus={autoFocus}
      onRename={name => {
        canvas.updateFunction(id, { name });
        return canvas.getFunction(id).name;
      }}
    />
  </div>
);

const FunctionSettings = ({ canvas, definition }: { canvas: Wirer, definition: FunctionDefinition }) => {
  const { id, isStep, inputs, outputs } = definition;
  const isUnnamed = useUnnamed(canvas, id);

  return (
    <>
      <FunctionName canvas={canvas} definition={definition} autoFocus={isUnnamed} />
      <ParamList label="Input" params={inputs} onChange={inputs => canvas.updateFunction(id, { inputs })} />
      <ParamList label="Output" params={outputs} onChange={outputs => canvas.updateFunction(id, { outputs })} />
      <section>
        <label className="wirer-variable-constant">
          <input type="checkbox" checked={isStep} onChange={event => canvas.updateFunction(id, { isStep: event.target.checked })} />
          Runs as a step
        </label>
        <p className="wirer-search-note">
          {isStep ? 'It runs when the flow reaches it, and the flow goes on after return.' : 'It has no flow, and gives a new value each time one is read.'}
        </p>
      </section>
    </>
  );
};

const FunctionEntry = ({ canvas, definition }: { canvas: Wirer, definition: FunctionDefinition }) => {
  const [isConfirming, setConfirming] = React.useState(false);
  const { id, name } = definition;
  const isUnnamed = useUnnamed(canvas, id);
  const uses = canvas.getFunctionUses(id).length;
  const places = `${uses} place${uses === 1 ? '' : 's'}`;

  return (
    <li className="wirer-variable">
      <FunctionName canvas={canvas} definition={definition} autoFocus={isUnnamed} />
      <p className="wirer-search-note">{uses ? `Used in ${places}` : 'Not used yet'}</p>
      {isConfirming ? (
        <div role="alert" className="wirer-variable-confirm">
          <p>{name} is used in {places}. Delete it and those nodes stop working.</p>
          <button type="button" onClick={() => canvas.removeFunction(id)}>Delete</button>
          <button type="button" autoFocus onClick={() => setConfirming(false)}>Keep</button>
        </div>
      ) : (
        <div className="wirer-variable-confirm">
          <button type="button" aria-label={`Open ${name}`} onClick={() => canvas.open(id)}>Open</button>
          <button type="button" aria-label={`Duplicate ${name}`} onClick={() => canvas.duplicateFunction(id)}>Duplicate</button>
          <button type="button" aria-label={`Delete ${name}`} onClick={() => uses ? setConfirming(true) : canvas.removeFunction(id)}>Delete</button>
        </div>
      )}
    </li>
  );
};

const FunctionList = ({ canvas }: { canvas: Wirer }) => {
  const add = () => {
    const { id } = canvas.addFunction();
    canvas.unnamedId = id;
    canvas.open(id);
  };

  return (
    <section>
      <h3>Functions</h3>
      <button type="button" className="wirer-chip is-function" onClick={add}>New function</button>
      {!canvas.functions.length && (
        <p className="wirer-search-note">A function is a group of nodes you can use in many places. Change it once and every place follows.</p>
      )}
      <ul>
        {canvas.functions.map(definition => <FunctionEntry key={definition.id} canvas={canvas} definition={definition} />)}
      </ul>
    </section>
  );
};

/** What the shown canvas declares. The canvas is the main one. */
const Details = ({ canvas }: { canvas: Wirer }) => {
  const [, update] = React.useReducer((count: number) => count + 1, 0);
  React.useEffect(() => {
    const unsubscribe = [canvas.subscribe(update, 'functions'), canvas.subscribe(update, 'view'), canvas.subscribe(update, 'flow')];
    return () => unsubscribe.forEach(stop => stop());
  }, [canvas]);
  const { shown } = canvas;
  const { definition } = shown;

  return (
    <aside className="wirer-variables" aria-label="Details">
      <div key={definition?.id ?? 'main'} className="wirer-variables-content">
        {definition ? <FunctionSettings canvas={canvas} definition={definition} /> : <FunctionList canvas={canvas} />}
        {definition && (
          <section>
            <h3>Variables in {definition.name}</h3>
            <VariableList owner={shown}>These start over each time the function is called.</VariableList>
          </section>
        )}
        <section>
          <h3>{definition ? 'Shared variables' : 'Variables'}</h3>
          <VariableList owner={canvas} canvas={shown}>
            {definition
              ? 'The main flow and every function can use these.'
              : 'A variable keeps a value while the flow runs. To name what a node returns, right-click its output.'}
          </VariableList>
        </section>
      </div>
    </aside>
  );
};

export default Details;
