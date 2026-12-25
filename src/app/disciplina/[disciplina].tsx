import { Redirect, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

import { TituloConMarca } from '@/componentes/TituloConMarca';
import { NOMBRE_DE_DISCIPLINA } from '@/datos/entrenos';
import { PaginaDeGimnasio } from '@/gimnasio/PaginaDeGimnasio';

/**
 * La página de una disciplina, entre «Apuntar un entreno» y el editor: en la
 * cabecera, su marca y su nombre, y debajo, lo que se puede hacer en ella. Por
 * ahora solo se abre la del gimnasio; las demás siguen con «Pronto» en Apuntar,
 * y quien abra su dirección va allí.
 */
export default function PaginaDeDisciplina() {
  const { disciplina } = useLocalSearchParams<{ disciplina: string }>();
  if (disciplina !== 'gimnasio') return <Redirect href="/apuntar" />;
  return <Gimnasio />;
}

function Gimnasio() {
  const nombre = NOMBRE_DE_DISCIPLINA.gimnasio;
  // En Android, la pila recibe un título vacío, para que la marca empiece justo después de la
  // flecha, y TalkBack no tiene qué decir al abrir la pantalla: se le dice el nombre. Solo cuando
  // la página es la que se ve: con un entreno en marcha se abre debajo del editor.
  useFocusEffect(
    useCallback(() => {
      if (Platform.OS === 'android') AccessibilityInfo.announceForAccessibility(nombre);
    }, [nombre]),
  );
  return (
    <>
      <Stack.Screen
        options={{
          headerShown: true,
          title: Platform.OS === 'android' ? '' : nombre,
          headerTitle: () => <TituloConMarca disciplina="gimnasio" titulo={nombre} />,
        }}
      />
      <PaginaDeGimnasio />
    </>
  );
}
