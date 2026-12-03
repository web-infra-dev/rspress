import type {
  CallExpression,
  ImportDeclaration,
  ImportSpecifier,
  MemberExpression,
  ObjectExpression,
  Program,
  Property,
} from 'estree';
import type { Plugin } from 'unified';
import {
  CODE_BLOCK_ICON_THEME_SOURCE,
  INTERNAL_CODE_BLOCK_ICON_PROP,
} from '../rehypePlugins/transformers/add-filename';

function getPropertyKeyName(prop: Property): string | undefined {
  if (prop.computed) {
    return undefined;
  }
  if (prop.key.type === 'Identifier') {
    return prop.key.name;
  }
  if (prop.key.type === 'Literal' && typeof prop.key.value === 'string') {
    return prop.key.value;
  }
  return undefined;
}

function getComponentsTagName(node: unknown): string | undefined {
  if (!node || typeof node !== 'object') {
    return undefined;
  }
  const member = node as MemberExpression;
  if (
    member.type === 'MemberExpression' &&
    !member.computed &&
    member.object.type === 'Identifier' &&
    member.object.name === '_components' &&
    member.property.type === 'Identifier'
  ) {
    return member.property.name;
  }
  return undefined;
}

function createIdentifierProp(key: string, localName: string): Property {
  return {
    type: 'Property',
    method: false,
    shorthand: false,
    computed: false,
    kind: 'init',
    key: {
      type: 'Identifier',
      name: key,
    },
    value: {
      type: 'Identifier',
      name: localName,
    },
  };
}

function walkEstree(
  node: unknown,
  onPreProps: (obj: ObjectExpression) => void,
) {
  if (!node || typeof node !== 'object') {
    return;
  }
  if (Array.isArray(node)) {
    for (let i = 0; i < node.length; i++) {
      walkEstree(node[i], onPreProps);
    }
    return;
  }

  const record = node as Record<string, unknown>;
  const type = record.type;

  // Prune subtrees that can never contain another <pre> code block.
  if (type === 'CallExpression') {
    const call = node as CallExpression;
    const args = call.arguments;
    if (args.length >= 2) {
      const tagName = getComponentsTagName(args[0]);
      if (tagName === 'pre') {
        if (args[1].type === 'ObjectExpression') {
          onPreProps(args[1]);
        }
        // Shiki <pre> children are <code> + thousands of token <span> nodes; skip descending.
        return;
      }
      if (tagName === 'code') {
        return;
      }
    }
  } else if (
    type === 'Literal' ||
    type === 'Identifier' ||
    type === 'ImportDeclaration'
  ) {
    return;
  }

  for (const key in record) {
    if (
      key === 'type' ||
      key === 'loc' ||
      key === 'position' ||
      key === 'start' ||
      key === 'end' ||
      key === 'data'
    ) {
      continue;
    }
    const value = record[key];
    if (value && typeof value === 'object') {
      walkEstree(value, onPreProps);
    }
  }
}

export const recmaCodeBlockIcon: Plugin<[], Program> = () => {
  return tree => {
    const iconImports = new Map<string, string>();

    const getOrAddIconIdentifier = (iconExport: string): string => {
      let localName = iconImports.get(iconExport);
      if (!localName) {
        localName = `_rpCodeIcon${iconImports.size}`;
        iconImports.set(iconExport, localName);
      }
      return localName;
    };

    walkEstree(tree, obj => {
      const markerIndex = obj.properties.findIndex(
        prop =>
          prop.type === 'Property' &&
          getPropertyKeyName(prop) === INTERNAL_CODE_BLOCK_ICON_PROP,
      );
      if (markerIndex === -1) {
        return;
      }

      const markerProp = obj.properties[markerIndex] as Property;
      const hasExplicitTitleIcon = obj.properties.some(
        prop =>
          prop.type === 'Property' && getPropertyKeyName(prop) === 'titleIcon',
      );

      if (
        hasExplicitTitleIcon ||
        markerProp.value.type !== 'Literal' ||
        typeof markerProp.value.value !== 'string' ||
        !markerProp.value.value
      ) {
        obj.properties.splice(markerIndex, 1);
        return;
      }

      const iconIdent = getOrAddIconIdentifier(markerProp.value.value);
      obj.properties[markerIndex] = createIdentifierProp(
        'titleIcon',
        iconIdent,
      );
    });

    if (iconImports.size > 0) {
      const specifiers: ImportSpecifier[] = [];
      for (const [iconExport, localName] of iconImports) {
        specifiers.push({
          type: 'ImportSpecifier',
          imported: {
            type: 'Identifier',
            name: iconExport,
          },
          local: {
            type: 'Identifier',
            name: localName,
          },
        });
      }

      const importNode: ImportDeclaration = {
        type: 'ImportDeclaration',
        attributes: [],
        specifiers,
        source: {
          type: 'Literal',
          value: CODE_BLOCK_ICON_THEME_SOURCE,
          raw: JSON.stringify(CODE_BLOCK_ICON_THEME_SOURCE),
        },
      };

      tree.body.unshift(importNode);
    }
  };
};
