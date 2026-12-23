import { apiErrorMessage } from './apiError';

it('uses service messages from both HTTP and business failures', () => {
  const errorMessage = 'Old password is incorrect';
  expect(apiErrorMessage({ response: { data: { errorMessage } } })).toBe(errorMessage);
  expect(apiErrorMessage({ data: { message: 'Already removed' } })).toBe('Already removed');
  expect(apiErrorMessage(Object.assign(new Error('Rejected'), { name: 'BizError' }))).toBe(
    'Rejected',
  );
});

it('ignores transport exceptions and non-text error details', () => {
  expect(apiErrorMessage(new Error('Transport details'))).toBeUndefined();
  expect(apiErrorMessage({ response: { data: { errorMessage: { code: 400 } } } })).toBeUndefined();
  expect(apiErrorMessage(undefined)).toBeUndefined();
});
