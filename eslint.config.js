'use strict';

const wikimedia = require( 'eslint-config-wikimedia/flat' );

module.exports = [
	{ ignores: [ 'node_modules/**' ] },
	...wikimedia( 'common' ),
	{
		files: [ '**/*.js' ],
		languageOptions: {
			globals: {
				...require( 'globals' ).browser,
				$: 'readonly',
				jQuery: 'readonly',
				L: 'readonly',
				d3: 'readonly'
			}
		},
		settings: {
			jsdoc: { mode: 'typescript' }
		},
		rules: {
			// Inline callbacks are exempt; named functions and methods need documentation
			'jsdoc/require-jsdoc': [
				'error',
				{
					require: {
						FunctionDeclaration: true,
						MethodDefinition: true,
						FunctionExpression: true
					},
					contexts: [ 'Property > FunctionExpression', 'AssignmentExpression > FunctionExpression' ]
				}
			],
			'jsdoc/no-undefined-types': [ 'error', { definedTypes: [ 'JQuery' ] } ],
			indent: [
				'error',
				'tab',
				{
					MemberExpression: 'off',
					SwitchCase: 1,
					ignoredNodes: [ 'FunctionExpression > *', 'VariableDeclaration' ]
				}
			],
			'key-spacing': [ 'error', { mode: 'minimum' } ],
			'wrap-iife': 'off',
			'no-console': 'error'
		}
	},
	{
		files: [ 'test/**/*.js' ],
		languageOptions: {
			sourceType: 'commonjs',
			globals: {
				...require( 'globals' ).node
			}
		},
		rules: {
			'es-x/no-async-functions': 'off',
			'jsdoc/require-returns': 'off',
			'jsdoc/require-param-type': 'off',
			'jsdoc/no-blank-blocks': 'off',
			'security/detect-non-literal-fs-filename': 'off',
			'es-x/no-object-assign': 'off',
			'no-await-in-loop': 'off'
		}
	},
	{
		files: [ 'eslint.config.js' ],
		languageOptions: {
			globals: {
				module: 'readonly',
				require: 'readonly'
			}
		},
		rules: {
			'no-console': 'off'
		}
	}
];
